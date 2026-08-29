// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./IMovementSphere.sol";

/**
 * @title MovementSphere
 * @notice Dedicated smart contract representing a decentralized Sphere (community) in The Movement DAO.
 * @dev Manages participants, MVT treasury donations, contributor tipping, and community voting proposals.
 */
contract MovementSphere is IMovementSphere, ReentrancyGuard {
    using SafeERC20 for IERC20;

    string public override name;
    string public override description;
    string public override category;
    string public override tags;
    address public override creator;
    uint256 public override createdAt;
    address public override masterContract;
    address public override mvtToken;

    address[] private _members;
    mapping(address => bool) public override isMember;
    mapping(address => uint256) public memberJoinedAt;
    mapping(address => uint256) private _memberIndex;

    uint256 public totalMVTDonated;
    uint256 public totalETHDonated;
    mapping(address => uint256) public mvtDonatedBy;
    mapping(address => uint256) public ethDonatedBy;

    mapping(address => uint256) public tipsGivenMVT;
    mapping(address => uint256) public tipsReceivedMVT;
    mapping(address => uint256) public tipsGivenETH;
    mapping(address => uint256) public tipsReceivedETH;

    mapping(uint256 => Proposal) private _proposals;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => mapping(address => bool)) public voteSupport;
    uint256 public proposalCount;

    modifier onlyMember() {
        require(isMember[msg.sender], "MovementSphere: Caller is not a sphere member");
        _;
    }

    modifier onlyCreator() {
        require(msg.sender == creator, "MovementSphere: Caller is not the creator");
        _;
    }

    constructor(
        string memory _name,
        string memory _description,
        string memory _category,
        string memory _tags,
        address _creator,
        address _masterContract,
        address _mvtToken
    ) {
        require(_creator != address(0), "MovementSphere: Invalid creator");
        require(_mvtToken != address(0), "MovementSphere: Invalid MVT token address");

        name = _name;
        description = _description;
        category = _category;
        tags = _tags;
        creator = _creator;
        masterContract = _masterContract;
        mvtToken = _mvtToken;
        createdAt = block.timestamp;

        // Auto-join creator
        _addMember(_creator);
    }

    /**
     * @notice Join the Sphere with 1-click transaction.
     */
    function joinSphere() external override {
        require(!isMember[msg.sender], "MovementSphere: Already a member");
        _addMember(msg.sender);
    }

    /**
     * @notice Leave the Sphere.
     */
    function leaveSphere() external override onlyMember {
        _removeMember(msg.sender);
    }

    /**
     * @notice Get all active sphere member addresses.
     */
    function getMembers() external view override returns (address[] memory) {
        return _members;
    }

    /**
     * @notice Get count of active sphere members.
     */
    function getMemberCount() external view override returns (uint256) {
        return _members.length;
    }

    /**
     * @notice Donate MVT tokens to the Sphere treasury to foster growth and fund initiatives.
     * @param amount Amount of MVT tokens (in wei / 10^18 units).
     */
    function donateMVT(uint256 amount) external override nonReentrant {
        require(amount > 0, "MovementSphere: Donation amount must be greater than zero");
        
        IERC20(mvtToken).safeTransferFrom(msg.sender, address(this), amount);

        totalMVTDonated += amount;
        mvtDonatedBy[msg.sender] += amount;

        emit DonationReceived(msg.sender, amount, 0);
    }

    /**
     * @notice Donate native ETH to the Sphere treasury.
     */
    function donateETH() external payable override nonReentrant {
        require(msg.value > 0, "MovementSphere: Donation value must be greater than zero");

        totalETHDonated += msg.value;
        ethDonatedBy[msg.sender] += msg.value;

        emit DonationReceived(msg.sender, 0, msg.value);
    }

    /**
     * @notice Tip a valuable contributor directly in MVT tokens.
     * @param recipient Contributor receiving the tip.
     * @param amount Amount of MVT tokens to tip.
     * @param reason Description/reason for the tip.
     */
    function tipMemberDirect(
        address recipient,
        uint256 amount,
        string calldata reason
    ) external override nonReentrant {
        require(recipient != address(0), "MovementSphere: Invalid recipient address");
        require(recipient != msg.sender, "MovementSphere: Cannot tip oneself");
        require(amount > 0, "MovementSphere: Tip amount must be greater than zero");

        IERC20(mvtToken).safeTransferFrom(msg.sender, recipient, amount);

        tipsGivenMVT[msg.sender] += amount;
        tipsReceivedMVT[recipient] += amount;

        emit MemberTipped(msg.sender, recipient, amount, true, reason);
    }

    /**
     * @notice Tip a valuable contributor directly in native ETH.
     * @param recipient Contributor receiving the tip.
     * @param reason Description/reason for the tip.
     */
    function tipMemberETH(
        address payable recipient,
        string calldata reason
    ) external payable override nonReentrant {
        require(recipient != address(0), "MovementSphere: Invalid recipient address");
        require(recipient != msg.sender, "MovementSphere: Cannot tip oneself");
        require(msg.value > 0, "MovementSphere: Tip value must be greater than zero");

        tipsGivenETH[msg.sender] += msg.value;
        tipsReceivedETH[recipient] += msg.value;

        (bool sent, ) = recipient.call{value: msg.value}("");
        require(sent, "MovementSphere: ETH transfer failed");

        emit MemberTipped(msg.sender, recipient, msg.value, false, reason);
    }

    /**
     * @notice Create a governance / treasury voting proposal within the Sphere.
     */
    function createProposal(
        string calldata title,
        string calldata descriptionText,
        address target,
        uint256 value,
        bytes calldata data,
        uint256 mvtAmount,
        uint256 votingDuration
    ) external override onlyMember returns (uint256 proposalId) {
        require(bytes(title).length > 0, "MovementSphere: Title cannot be empty");
        require(votingDuration >= 10 seconds, "MovementSphere: Voting duration too short");
        require(votingDuration <= 30 days, "MovementSphere: Voting duration exceeds 30 days");

        if (mvtAmount > 0) {
            require(target != address(0), "MovementSphere: Target required for MVT disbursement");
            require(
                IERC20(mvtToken).balanceOf(address(this)) >= mvtAmount,
                "MovementSphere: Insufficient treasury MVT balance"
            );
        }

        if (value > 0) {
            require(target != address(0), "MovementSphere: Target required for ETH disbursement");
            require(address(this).balance >= value, "MovementSphere: Insufficient treasury ETH balance");
        }

        proposalId = ++proposalCount;
        Proposal storage p = _proposals[proposalId];
        p.id = proposalId;
        p.proposer = msg.sender;
        p.title = title;
        p.description = descriptionText;
        p.target = target;
        p.value = value;
        p.data = data;
        p.mvtAmount = mvtAmount;
        p.startTime = block.timestamp;
        p.endTime = block.timestamp + votingDuration;
        p.forVotes = 0;
        p.againstVotes = 0;
        p.executed = false;
        p.canceled = false;

        emit ProposalCreated(proposalId, msg.sender, title, p.startTime, p.endTime);
    }

    /**
     * @notice Cast a vote on an active proposal.
     */
    function castVote(uint256 proposalId, bool support) external override onlyMember {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "MovementSphere: Proposal does not exist");
        require(!p.canceled, "MovementSphere: Proposal is canceled");
        require(block.timestamp >= p.startTime, "MovementSphere: Voting not started");
        require(block.timestamp <= p.endTime, "MovementSphere: Voting ended");
        require(!hasVoted[proposalId][msg.sender], "MovementSphere: Already voted on proposal");

        hasVoted[proposalId][msg.sender] = true;
        voteSupport[proposalId][msg.sender] = support;

        if (support) {
            p.forVotes += 1;
        } else {
            p.againstVotes += 1;
        }

        emit VoteCast(proposalId, msg.sender, support, 1);
    }

    /**
     * @notice Execute an approved proposal after voting concludes.
     */
    function executeProposal(uint256 proposalId)
        external
        override
        nonReentrant
        returns (bytes memory result)
    {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "MovementSphere: Proposal does not exist");
        require(!p.canceled, "MovementSphere: Proposal canceled");
        require(!p.executed, "MovementSphere: Proposal already executed");
        require(block.timestamp > p.endTime, "MovementSphere: Voting still active");
        require(p.forVotes > p.againstVotes, "MovementSphere: Proposal did not pass");
        require(p.forVotes > 0, "MovementSphere: Zero affirmative votes");

        p.executed = true;

        // Disburse MVT if requested
        if (p.mvtAmount > 0) {
            IERC20(mvtToken).safeTransfer(p.target, p.mvtAmount);
        }

        // Execute external call or ETH transfer if target provided
        if (p.target != address(0) && (p.value > 0 || p.data.length > 0)) {
            (bool success, bytes memory callResult) = p.target.call{value: p.value}(p.data);
            require(success, "MovementSphere: External call failed");
            result = callResult;
        }

        emit ProposalExecuted(proposalId);
    }

    /**
     * @notice Cancel proposal (only proposer or sphere creator if unexecuted).
     */
    function cancelProposal(uint256 proposalId) external override {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "MovementSphere: Proposal does not exist");
        require(!p.executed, "MovementSphere: Cannot cancel executed proposal");
        require(!p.canceled, "MovementSphere: Already canceled");
        require(
            msg.sender == p.proposer || msg.sender == creator,
            "MovementSphere: Unauthorized to cancel proposal"
        );

        p.canceled = true;
        emit ProposalCanceled(proposalId);
    }

    /**
     * @notice Get state of a proposal.
     */
    function getProposalState(uint256 proposalId) public view returns (ProposalState) {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "MovementSphere: Proposal does not exist");

        if (p.canceled) return ProposalState.Canceled;
        if (p.executed) return ProposalState.Executed;
        if (block.timestamp <= p.endTime) return ProposalState.Active;
        if (p.forVotes > p.againstVotes && p.forVotes > 0) return ProposalState.Passed;
        return ProposalState.Rejected;
    }

    /**
     * @notice Fetch proposal details.
     */
    function getProposal(uint256 proposalId)
        external
        view
        override
        returns (
            uint256 id,
            address proposer,
            string memory title,
            string memory desc,
            address target,
            uint256 value,
            uint256 mvtAmount,
            uint256 startTime,
            uint256 endTime,
            uint256 forVotes,
            uint256 againstVotes,
            bool executed,
            bool canceled,
            ProposalState state
        )
    {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "MovementSphere: Proposal does not exist");

        return (
            p.id,
            p.proposer,
            p.title,
            p.description,
            p.target,
            p.value,
            p.mvtAmount,
            p.startTime,
            p.endTime,
            p.forVotes,
            p.againstVotes,
            p.executed,
            p.canceled,
            getProposalState(proposalId)
        );
    }

    /**
     * @notice Retrieve treasury balances for MVT and ETH.
     */
    function getTreasuryBalances()
        external
        view
        override
        returns (uint256 mvtBalance, uint256 ethBalance)
    {
        mvtBalance = IERC20(mvtToken).balanceOf(address(this));
        ethBalance = address(this).balance;
    }

    /**
     * @notice Returns total number of sphere proposals.
     */
    function getProposalCount() external view override returns (uint256) {
        return proposalCount;
    }

    // Internal helpers
    function _addMember(address account) internal {
        isMember[account] = true;
        memberJoinedAt[account] = block.timestamp;
        _memberIndex[account] = _members.length;
        _members.push(account);

        emit MemberJoined(account, block.timestamp);
    }

    function _removeMember(address account) internal {
        require(_members.length > 0, "MovementSphere: No members to remove");

        uint256 index = _memberIndex[account];
        uint256 lastIndex = _members.length - 1;

        if (index != lastIndex) {
            address lastMember = _members[lastIndex];
            _members[index] = lastMember;
            _memberIndex[lastMember] = index;
        }

        _members.pop();
        delete _memberIndex[account];
        delete isMember[account];

        emit MemberLeft(account, block.timestamp);
    }

    receive() external payable {
        if (msg.value > 0) {
            totalETHDonated += msg.value;
            ethDonatedBy[msg.sender] += msg.value;
            emit DonationReceived(msg.sender, 0, msg.value);
        }
    }
}
