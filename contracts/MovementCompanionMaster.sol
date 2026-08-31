// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./IMovementCompanionMaster.sol";
import "./MovementSphere.sol";

/**
 * @title MovementCompanionMaster
 * @notice Master entry point and discovery registry for The Movement Companion DApp.
 * @dev Holds the directory of all active Spheres, enables factory creation, and coordinates DAO-wide proposals.
 */
contract MovementCompanionMaster is IMovementCompanionMaster, Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public override defaultMvtToken;
    address[] public registeredSpheres;
    mapping(address => bool) public override isRegisteredSphere;

    mapping(uint256 => MasterProposal) private _masterProposals;
    mapping(uint256 => mapping(address => bool)) public hasVotedMaster;
    mapping(uint256 => mapping(address => bool)) public voteSupportMaster;
    uint256 public masterProposalCount;

    constructor(address _mvtToken) Ownable(msg.sender) {
        require(_mvtToken != address(0), "MovementMaster: Invalid token address");
        defaultMvtToken = _mvtToken;
    }

    /**
     * @notice Deploy and register a new Sphere in one transaction.
     */
    function createSphere(
        string calldata name,
        string calldata description,
        string calldata category,
        string calldata tags
    ) external override returns (address sphereAddress) {
        require(bytes(name).length > 0, "MovementMaster: Sphere name required");

        MovementSphere newSphere = new MovementSphere(
            name,
            description,
            category,
            tags,
            msg.sender,
            address(this),
            defaultMvtToken
        );

        sphereAddress = address(newSphere);
        registeredSpheres.push(sphereAddress);
        isRegisteredSphere[sphereAddress] = true;

        emit SphereCreated(sphereAddress, msg.sender, name, category, block.timestamp);
        emit SphereRegistered(sphereAddress, msg.sender);
    }

    /**
     * @notice Register an independently deployed Sphere contract.
     */
    function registerSphere(address sphereAddress) external override {
        require(sphereAddress != address(0), "MovementMaster: Invalid sphere address");
        require(!isRegisteredSphere[sphereAddress], "MovementMaster: Sphere already registered");

        MovementSphere sphere = MovementSphere(payable(sphereAddress));
        require(
            sphere.masterContract() == address(this),
            "MovementMaster: Master contract mismatch"
        );

        registeredSpheres.push(sphereAddress);
        isRegisteredSphere[sphereAddress] = true;

        emit SphereRegistered(sphereAddress, msg.sender);
    }

    /**
     * @notice Returns full list of registered Sphere contract addresses.
     */
    function getAllSpheres() external view override returns (address[] memory) {
        return registeredSpheres;
    }

    /**
     * @notice Returns total number of registered Spheres.
     */
    function getSphereCount() external view override returns (uint256) {
        return registeredSpheres.length;
    }

    /**
     * @notice Retrieve Sphere address by index.
     */
    function getSphereAtIndex(uint256 index) external view override returns (address) {
        require(index < registeredSpheres.length, "MovementMaster: Index out of bounds");
        return registeredSpheres[index];
    }

    /**
     * @notice Get formatted summary of an individual Sphere.
     */
    function getSphereSummary(address sphereAddress)
        public
        view
        override
        returns (SphereSummary memory summary)
    {
        require(isRegisteredSphere[sphereAddress], "MovementMaster: Unregistered sphere");

        MovementSphere sphere = MovementSphere(payable(sphereAddress));
        (uint256 mvtBal, uint256 ethBal) = sphere.getTreasuryBalances();

        summary = SphereSummary({
            sphereAddress: sphereAddress,
            name: sphere.name(),
            description: sphere.description(),
            category: sphere.category(),
            tags: sphere.tags(),
            creator: sphere.creator(),
            createdAt: sphere.createdAt(),
            memberCount: sphere.getMemberCount(),
            treasuryMVT: mvtBal,
            treasuryETH: ethBal,
            proposalCount: sphere.proposalCount()
        });
    }

    /**
     * @notice Get summaries for all registered Spheres for fast DApp indexing.
     */
    function getAllSpheresSummary() external view override returns (SphereSummary[] memory) {
        uint256 len = registeredSpheres.length;
        SphereSummary[] memory summaries = new SphereSummary[](len);

        for (uint256 i = 0; i < len; i++) {
            summaries[i] = getSphereSummary(registeredSpheres[i]);
        }

        return summaries;
    }

    /**
     * @notice Find spheres matching a specific category name.
     */
    function findSpheresByCategory(string calldata category)
        external
        view
        override
        returns (address[] memory)
    {
        uint256 matchCount = 0;
        uint256 len = registeredSpheres.length;

        for (uint256 i = 0; i < len; i++) {
            MovementSphere sphere = MovementSphere(payable(registeredSpheres[i]));
            if (keccak256(bytes(sphere.category())) == keccak256(bytes(category))) {
                matchCount++;
            }
        }

        address[] memory matches = new address[](matchCount);
        uint256 idx = 0;

        for (uint256 i = 0; i < len; i++) {
            MovementSphere sphere = MovementSphere(payable(registeredSpheres[i]));
            if (keccak256(bytes(sphere.category())) == keccak256(bytes(category))) {
                matches[idx++] = registeredSpheres[i];
            }
        }

        return matches;
    }

    /**
     * @notice Create a Master / Global DAO-wide voting proposal (outside individual Spheres).
     */
    function createMasterProposal(
        string calldata title,
        string calldata description,
        address target,
        uint256 value,
        bytes calldata data,
        uint256 mvtAmount,
        uint256 votingDuration
    ) external override returns (uint256 proposalId) {
        require(bytes(title).length > 0, "MovementMaster: Title cannot be empty");
        require(votingDuration >= 10 seconds, "MovementMaster: Duration too short");
        require(votingDuration <= 30 days, "MovementMaster: Duration too long");

        // Require proposer to hold at least 1 MVT (1e18) to prevent spam
        require(
            IERC20(defaultMvtToken).balanceOf(msg.sender) > 0,
            "MovementMaster: Must hold MVT to propose"
        );

        if (mvtAmount > 0) {
            require(target != address(0), "MovementMaster: Target required for MVT transfer");
            require(
                IERC20(defaultMvtToken).balanceOf(address(this)) >= mvtAmount,
                "MovementMaster: Insufficient DAO MVT treasury"
            );
        }

        if (value > 0) {
            require(target != address(0), "MovementMaster: Target required for ETH transfer");
            require(address(this).balance >= value, "MovementMaster: Insufficient DAO ETH treasury");
        }

        proposalId = ++masterProposalCount;
        MasterProposal storage p = _masterProposals[proposalId];
        p.id = proposalId;
        p.proposer = msg.sender;
        p.title = title;
        p.description = description;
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

        emit MasterProposalCreated(proposalId, msg.sender, title, p.startTime, p.endTime);
    }

    /**
     * @notice Vote on a Master DAO proposal with MVT token weighting.
     */
    function voteMasterProposal(uint256 proposalId, bool support) external override {
        MasterProposal storage p = _masterProposals[proposalId];
        require(p.id != 0, "MovementMaster: Proposal does not exist");
        require(!p.canceled, "MovementMaster: Proposal canceled");
        require(block.timestamp >= p.startTime, "MovementMaster: Voting not active");
        require(block.timestamp <= p.endTime, "MovementMaster: Voting ended");
        require(!hasVotedMaster[proposalId][msg.sender], "MovementMaster: Already voted");

        uint256 tokenWeight = IERC20(defaultMvtToken).balanceOf(msg.sender);
        require(tokenWeight > 0, "MovementMaster: Must hold MVT to vote");

        hasVotedMaster[proposalId][msg.sender] = true;
        voteSupportMaster[proposalId][msg.sender] = support;

        if (support) {
            p.forVotes += tokenWeight;
        } else {
            p.againstVotes += tokenWeight;
        }

        emit MasterVoteCast(proposalId, msg.sender, support, tokenWeight);
    }

    /**
     * @notice Execute an approved Master DAO proposal.
     */
    function executeMasterProposal(uint256 proposalId)
        external
        override
        nonReentrant
        returns (bytes memory result)
    {
        MasterProposal storage p = _masterProposals[proposalId];
        require(p.id != 0, "MovementMaster: Proposal does not exist");
        require(!p.canceled, "MovementMaster: Proposal canceled");
        require(!p.executed, "MovementMaster: Already executed");
        require(block.timestamp > p.endTime, "MovementMaster: Voting still active");
        require(p.forVotes > p.againstVotes, "MovementMaster: Proposal did not pass");
        require(p.forVotes > 0, "MovementMaster: Zero affirmative votes");

        p.executed = true;

        if (p.mvtAmount > 0) {
            IERC20(defaultMvtToken).safeTransfer(p.target, p.mvtAmount);
        }

        if (p.target != address(0) && (p.value > 0 || p.data.length > 0)) {
            (bool success, bytes memory callResult) = p.target.call{value: p.value}(p.data);
            require(success, "MovementMaster: External execution failed");
            result = callResult;
        }

        emit MasterProposalExecuted(proposalId);
    }

    /**
     * @notice Cancel Master proposal (only proposer or owner if unexecuted).
     */
    function cancelMasterProposal(uint256 proposalId) external override {
        MasterProposal storage p = _masterProposals[proposalId];
        require(p.id != 0, "MovementMaster: Proposal does not exist");
        require(!p.executed, "MovementMaster: Proposal already executed");
        require(!p.canceled, "MovementMaster: Proposal already canceled");
        require(
            msg.sender == p.proposer || msg.sender == owner(),
            "MovementMaster: Unauthorized"
        );

        p.canceled = true;
        emit MasterProposalCanceled(proposalId);
    }

    /**
     * @notice Get state of a master proposal.
     */
    function getMasterProposalState(uint256 proposalId)
        public
        view
        returns (MasterProposalState)
    {
        MasterProposal storage p = _masterProposals[proposalId];
        require(p.id != 0, "MovementMaster: Proposal does not exist");

        if (p.canceled) return MasterProposalState.Canceled;
        if (p.executed) return MasterProposalState.Executed;
        if (block.timestamp <= p.endTime) return MasterProposalState.Active;
        if (p.forVotes > p.againstVotes && p.forVotes > 0) return MasterProposalState.Passed;
        return MasterProposalState.Rejected;
    }

    /**
     * @notice Fetch Master proposal details.
     */
    function getMasterProposal(uint256 proposalId)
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
            MasterProposalState state
        )
    {
        MasterProposal storage p = _masterProposals[proposalId];
        require(p.id != 0, "MovementMaster: Proposal does not exist");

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
            getMasterProposalState(proposalId)
        );
    }

    /**
     * @notice Returns total number of master proposals.
     */
    function getMasterProposalCount() external view override returns (uint256) {
        return masterProposalCount;
    }

    /**
     * @notice Update default MVT token address.
     */
    function setDefaultMvtToken(address _mvtToken) external onlyOwner {
        require(_mvtToken != address(0), "MovementMaster: Invalid address");
        defaultMvtToken = _mvtToken;
    }

    receive() external payable {}
}
