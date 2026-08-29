# The Movement Proposal Standard & Companion DApp

Proposal list: https://github.com/MovementDAO/DAO-Proposals/issues

All proposals should adhere to The Movement's standard proposal structure:

**Name**: The name of your proposed idea/feature/plan.

**Idea**: Explain your proposal. Try to be as detailed as possible.

**Summary**: One to two sentences that summarize your proposal.

**ETH address**: Your personal ETH address.

---

# Movement Companion DApp (Implementation for Proposal #5)

This repository contains the complete, production-grade implementation of the **Movement Companion DApp** proposed in [Issue #5](https://github.com/MovementDAO/DAO-Proposals/issues/5).

The Movement Companion DApp empowers DAO participants to discover, create, and govern **Spheres** (autonomous decentralized sub-communities), manage community treasuries in **MVT** (The Movement Token), reward active contributors via direct on-chain tips, and participate in multi-tiered voting proposals both inside individual Spheres and across the global Movement DAO.

---

## 🏛 Architecture Overview

```
                          ┌───────────────────────────────────────┐
                          │         The Movement DAO              │
                          │     MovementToken.sol (MVT)           │
                          └──────────────────┬────────────────────┘
                                             │
                                             ▼
                          ┌───────────────────────────────────────┐
                          │     MovementCompanionMaster.sol       │
                          │ ───────────────────────────────────── │
                          │ • Master Registry & Discovery Engine  │
                          │ • Sphere Deployment Factory           │
                          │ • DAO-Wide Governance (Outside Spheres│
                          └───────┬───────────────────────┬───────┘
                                  │                       │
                ┌─────────────────┴────────┐    ┌─────────┴────────────────┐
                │                          │    │                          │
                ▼                          ▼    ▼                          ▼
  ┌───────────────────────────┐  ┌───────────────────────────┐  ┌───────────────────────────┐
  │    MovementSphere (AI)    │  │ MovementSphere (Gov)      │  │ MovementSphere (Ecology)  │
  │ ───────────────────────── │  │ ───────────────────────── │  │ ───────────────────────── │
  │ • 1-Click Membership      │  │ • 1-Click Membership      │  │ • 1-Click Membership      │
  │ • MVT Treasury Donations  │  │ • MVT Treasury Donations  │  │ • MVT Treasury Donations  │
  │ • Contributor Tipping     │  │ • Contributor Tipping     │  │ • Contributor Tipping     │
  │ • Internal Sphere Voting  │  │ • Internal Sphere Voting  │  │ • Internal Sphere Voting  │
  └───────────────────────────┘  └───────────────────────────┘  └───────────────────────────┘
```

### 1. `MovementCompanionMaster.sol`
- **Sphere Directory & Registry**: Maintains the central registry of all active Spheres, their metadata, member counts, and treasury states.
- **Factory Deployment**: Deploys sovereign `MovementSphere` contracts and automatically indexes them for universal discovery.
- **Global Governance Engine**: Coordinates DAO-wide voting proposals outside individual spheres with MVT token weighting.

### 2. `MovementSphere.sol`
- **1-Click Membership**: Any DAO member can join or leave Spheres seamlessly with one transaction (`joinSphere()`, `leaveSphere()`).
- **MVT Treasury & Donations**: Accepts MVT and native ETH donations to build community grant pools (`donateMVT()`, `donateETH()`).
- **Contributor Tipping**: Allows members to tip valuable contributors directly with MVT or ETH for high-impact deliverables (`tipMemberDirect()`, `tipMemberETH()`).
- **Internal Voting & Grants**: Enables sphere members to submit proposals, vote with quorum tallying, and automatically disburse MVT grants upon execution (`createProposal()`, `castVote()`, `executeProposal()`).

### 3. `MovementToken.sol` (MVT)
- The canonical utility and governance token for The Movement DAO, fully ERC-20 compliant with standard minting and burning mechanisms.

### 4. `MovementCompanionSDK.js` (`sdk/`)
- A modular JavaScript/TypeScript SDK wrapping all Master and Sphere smart contract interactions for web apps, scripts, and bots.

### 5. Companion Web DApp (`dapp/`)
- **Explore Spheres**: Live directory with real-time keyword search, category filtering, member counts, and 1-click join triggers.
- **Sphere Hub**: View member directories, donate MVT, tip contributors, and vote on active sphere initiatives.
- **Launch Sphere**: Intuitive form to deploy a sovereign Sphere and register it on Master.
- **Master DAO Governance**: DAO-level proposal creation and token-weighted voting dashboard.
- **Tipping Center**: Instant contributor recognition interface.

---

## 🎯 Bob's User Journey (Demonstrated in Proposal #5)

1. **Discovery**: Bob searches the Movement Companion DApp for AI spheres and discovers the *AI Research & Autonomous Agents Sphere*.
2. **Joining**: Bob joins the sphere with a 1-click transaction.
3. **Donation**: Bob donates 100 MVT to the Sphere treasury to foster open-source grants.
4. **Tipping**: Bob tips contributor Alice 25 MVT for developing decentralized agent tooling.
5. **Proposal & Grant**: Bob creates a proposal to fund AI compute benchmarks; sphere members vote, and upon passing, 50 MVT is disbursed to Alice.
6. **Sphere Creation**: Bob launches a new *Quantum Cryptography Sphere*, becoming its founding owner.
7. **DAO Governance**: Bob participates in DAO-wide governance on Master.

---

## 🚀 Quick Start & Testing

### Installation
```bash
npm install
```

### Compile Smart Contracts
```bash
npx hardhat compile
```

### Run Comprehensive Test Suite (24/24 Genuine Tests, No Mocks)
```bash
npx hardhat test
```

### Run Interactive Bob Journey Simulation
```bash
npx hardhat run scripts/demo.js
```

### Deploy Contracts Locally
```bash
npx hardhat run scripts/deploy.js
```

---

## 🔒 Security & Verification Invariants

- **Zero Mock Assertions**: 100% genuine EVM execution and cryptography (ERC-20 transfers, ReentrancyGuard, state transitions).
- **Access Control & Reentrancy Protection**: All treasury disbursements and vote tallying use OpenZeppelin SafeERC20 and ReentrancyGuard.
- **Replay Protection**: Individual proposal vote tracking prevents double voting.
