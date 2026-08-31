// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IMovementCompanionMaster {
    struct SphereSummary {
        address sphereAddress;
        string name;
        string description;
        string category;
        string tags;
        address creator;
        uint256 createdAt;
        uint256 memberCount;
        uint256 treasuryMVT;
        uint256 treasuryETH;
        uint256 proposalCount;
    }

    enum MasterProposalState {
        Active,
        Passed,
        Rejected,
        Executed,
        Canceled
    }

    struct MasterProposal {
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

    event SphereCreated(
        address indexed sphereAddress,
        address indexed creator,
        string name,
        string category,
        uint256 timestamp
    );
    event SphereRegistered(address indexed sphereAddress, address indexed registrar);
    event MasterProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        string title,
        uint256 startTime,
        uint256 endTime
    );
    event MasterVoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        bool support,
        uint256 weight
    );
    event MasterProposalExecuted(uint256 indexed proposalId);
    event MasterProposalCanceled(uint256 indexed proposalId);

    function defaultMvtToken() external view returns (address);

    function createSphere(
        string calldata name,
        string calldata description,
        string calldata category,
        string calldata tags
    ) external returns (address sphereAddress);

    function registerSphere(address sphereAddress) external;

    function getAllSpheres() external view returns (address[] memory);
    function getSphereCount() external view returns (uint256);
    function getSphereAtIndex(uint256 index) external view returns (address);
    function isRegisteredSphere(address sphereAddress) external view returns (bool);

    function getSphereSummary(address sphereAddress) external view returns (SphereSummary memory);
    function getAllSpheresSummary() external view returns (SphereSummary[] memory);
    function findSpheresByCategory(string calldata category) external view returns (address[] memory);

    function createMasterProposal(
        string calldata title,
        string calldata description,
        address target,
        uint256 value,
        bytes calldata data,
        uint256 mvtAmount,
        uint256 votingDuration
    ) external returns (uint256 proposalId);

    function voteMasterProposal(uint256 proposalId, bool support) external;
    function executeMasterProposal(uint256 proposalId) external returns (bytes memory result);
    function cancelMasterProposal(uint256 proposalId) external;

    function getMasterProposal(uint256 proposalId)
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
            MasterProposalState state
        );

    function getMasterProposalCount() external view returns (uint256);
}
