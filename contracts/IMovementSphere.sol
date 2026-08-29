// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IMovementSphere {
    enum ProposalState {
        Active,
        Passed,
        Rejected,
        Executed,
        Canceled
    }

    struct Proposal {
        uint256 id;
        address proposer;
        string title;
        string description;
        address target;
        uint256 value;
        bytes data;
        uint256 mvtAmount;
        uint256 startTime;
        uint256 endTime;
        uint256 forVotes;
        uint256 againstVotes;
        bool executed;
        bool canceled;
    }

    event MemberJoined(address indexed member, uint256 timestamp);
    event MemberLeft(address indexed member, uint256 timestamp);
    event DonationReceived(address indexed donor, uint256 mvtAmount, uint256 ethAmount);
    event MemberTipped(
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        bool isToken,
        string reason
    );
    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        string title,
        uint256 startTime,
        uint256 endTime
    );
    event VoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        bool support,
        uint256 weight
    );
    event ProposalExecuted(uint256 indexed proposalId);
    event ProposalCanceled(uint256 indexed proposalId);

    function name() external view returns (string memory);
    function description() external view returns (string memory);
    function category() external view returns (string memory);
    function tags() external view returns (string memory);
    function creator() external view returns (address);
    function createdAt() external view returns (uint256);
    function masterContract() external view returns (address);
    function mvtToken() external view returns (address);

    function isMember(address account) external view returns (bool);
    function getMembers() external view returns (address[] memory);
    function getMemberCount() external view returns (uint256);

    function joinSphere() external;
    function leaveSphere() external;

    function donateMVT(uint256 amount) external;
    function donateETH() external payable;

    function tipMemberDirect(
        address recipient,
        uint256 amount,
        string calldata reason
    ) external;

    function tipMemberETH(
        address payable recipient,
        string calldata reason
    ) external payable;

    function createProposal(
        string calldata title,
        string calldata description,
        address target,
        uint256 value,
        bytes calldata data,
        uint256 mvtAmount,
        uint256 votingDuration
    ) external returns (uint256 proposalId);

    function castVote(uint256 proposalId, bool support) external;
    function executeProposal(uint256 proposalId) external returns (bytes memory result);
    function cancelProposal(uint256 proposalId) external;

    function getProposal(uint256 proposalId)
        external
        view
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
        );

    function getProposalCount() external view returns (uint256);
    function getTreasuryBalances() external view returns (uint256 mvtBalance, uint256 ethBalance);
}
