const hre = require("hardhat");

async function main() {
  console.log("========================================================================");
  console.log("   MOVEMENT COMPANION DAPP - COMPLETE BOB JOURNEY DEMONSTRATION");
  console.log("========================================================================\n");

  const [deployer, bob, alice, charlie] = await hre.ethers.getSigners();
  console.log(`[👤 Personas]`);
  console.log(`- Deployer (DAO Foundation): ${deployer.address}`);
  console.log(`- Bob (Community Participant & Sphere Creator): ${bob.address}`);
  console.log(`- Alice (Valued AI Contributor): ${alice.address}`);
  console.log(`- Charlie (DAO Voter): ${charlie.address}\n`);

  // Step 1: Deploy Token & Master
  console.log("--- 1. Infrastructure Deployment ---");
  const MovementTokenFactory = await hre.ethers.getContractFactory("MovementToken");
  const mvtToken = await MovementTokenFactory.deploy("The Movement Token", "MVT", deployer.address);
  await mvtToken.waitForDeployment();
  const mvtAddress = await mvtToken.getAddress();
  console.log(`[✓] MovementToken (MVT) deployed at: ${mvtAddress}`);

  const MovementCompanionMasterFactory = await hre.ethers.getContractFactory("MovementCompanionMaster");
  const master = await MovementCompanionMasterFactory.deploy(mvtAddress);
  await master.waitForDeployment();
  const masterAddress = await master.getAddress();
  console.log(`[✓] MovementCompanionMaster deployed at: ${masterAddress}\n`);

  // Step 2: Seed tokens
  console.log("--- 2. Distribute MVT Tokens ---");
  await mvtToken.transfer(bob.address, hre.ethers.parseEther("1000"));
  await mvtToken.transfer(alice.address, hre.ethers.parseEther("500"));
  await mvtToken.transfer(charlie.address, hre.ethers.parseEther("500"));
  console.log(`[✓] Transferred 1,000 MVT to Bob, 500 MVT to Alice, 500 MVT to Charlie\n`);

  // Step 3: Foundation creates AI Sphere
  console.log("--- 3. Foundation Deploys AI Sphere on Master ---");
  const createTx = await master.connect(deployer).createSphere(
    "AI Research & Autonomous Agents Sphere",
    "Fostering decentralized artificial intelligence and autonomous governance agents.",
    "AI & Innovation",
    "#ai #agents #ml"
  );
  await createTx.wait();
  const spheres = await master.getAllSpheres();
  const aiSphereAddress = spheres[0];
  console.log(`[✓] AI Sphere Deployed & Registered at: ${aiSphereAddress}\n`);

  const SphereFactory = await hre.ethers.getContractFactory("MovementSphere");
  const aiSphere = SphereFactory.attach(aiSphereAddress);

  // Step 4: Bob checks spheres & joins AI Sphere (Use Case 1)
  console.log("--- 4. Bob Explores Spheres & Joins AI Sphere (Use Case 1) ---");
  const summary = await master.getSphereSummary(aiSphereAddress);
  console.log(`[🔎] Bob queries Master Contract -> Discovered Sphere: "${summary.name}" (Category: ${summary.category})`);
  console.log(`[🔎] Current Members: ${summary.memberCount}`);

  console.log(`[+] Bob executes 1-click joinSphere()...`);
  await aiSphere.connect(bob).joinSphere();
  const isBobMember = await aiSphere.isMember(bob.address);
  console.log(`[✓] Bob membership confirmed: ${isBobMember}. Total members: ${await aiSphere.getMemberCount()}\n`);

  // Step 5: Bob donates 100 MVT to AI Sphere Treasury
  console.log("--- 5. Bob Donates 100 MVT to Sphere Treasury ---");
  const donationAmount = hre.ethers.parseEther("100");
  await mvtToken.connect(bob).approve(aiSphereAddress, donationAmount);
  await aiSphere.connect(bob).donateMVT(donationAmount);

  const [treasuryMVT, treasuryETH] = await aiSphere.getTreasuryBalances();
  console.log(`[✓] Sphere Treasury MVT Balance: ${hre.ethers.formatEther(treasuryMVT)} MVT`);
  console.log(`[✓] Bob Total Donated: ${hre.ethers.formatEther(await aiSphere.mvtDonatedBy(bob.address))} MVT\n`);

  // Step 6: Bob tips Alice 25 MVT for an awesome contribution
  console.log("--- 6. Bob Tips Valued Member Alice 25 MVT Directly ---");
  const tipAmount = hre.ethers.parseEther("25");
  await mvtToken.connect(bob).approve(aiSphereAddress, tipAmount);
  await aiSphere.connect(bob).tipMemberDirect(
    alice.address,
    tipAmount,
    "Outstanding contribution to autonomous agent smart contracts!"
  );
  console.log(`[✓] Tipped Alice 25 MVT. Alice MVT Balance: ${hre.ethers.formatEther(await mvtToken.balanceOf(alice.address))} MVT\n`);

  // Step 7: Bob creates a voting proposal inside the Sphere
  console.log("--- 7. Bob Creates a Voting Proposal inside AI Sphere ---");
  const grantAmount = hre.ethers.parseEther("50");
  const propTx = await aiSphere.connect(bob).createProposal(
    "Fund Open-Source LLM Benchmark Tool",
    "Allocate 50 MVT grant from sphere treasury to fund open-source decentralized AI benchmarks.",
    alice.address, // target recipient
    0, // 0 ETH
    "0x", // data
    grantAmount, // 50 MVT grant
    10 // 10 seconds voting duration
  );
  await propTx.wait();
  const propId = await aiSphere.proposalCount();
  console.log(`[✓] Sphere Proposal #${propId} Created by Bob: "Fund Open-Source LLM Benchmark Tool"\n`);

  // Step 8: Voting on the proposal
  console.log("--- 8. Sphere Members Cast Votes ---");
  await aiSphere.connect(bob).castVote(propId, true);
  console.log(`[✓] Bob voted FOR proposal #${propId}`);

  // Alice joins sphere and votes FOR
  await aiSphere.connect(alice).joinSphere();
  await aiSphere.connect(alice).castVote(propId, true);
  console.log(`[✓] Alice joined sphere and voted FOR proposal #${propId}\n`);

  // Step 9: Time advances and proposal is executed
  console.log("--- 9. Fast-Forward Voting Duration & Execute Proposal ---");
  await hre.network.provider.send("evm_increaseTime", [15]);
  await hre.network.provider.send("evm_mine");

  const aliceBalBefore = await mvtToken.balanceOf(alice.address);
  await aiSphere.connect(bob).executeProposal(propId);
  const aliceBalAfter = await mvtToken.balanceOf(alice.address);

  console.log(`[✓] Proposal #${propId} Executed!`);
  console.log(`[✓] Alice Received Grant of ${hre.ethers.formatEther(aliceBalAfter - aliceBalBefore)} MVT`);
  const [updatedTreasuryMVT] = await aiSphere.getTreasuryBalances();
  console.log(`[✓] Remaining Sphere Treasury: ${hre.ethers.formatEther(updatedTreasuryMVT)} MVT\n`);

  // Step 10: Bob creates a new Sphere from scratch (Use Case 2)
  console.log("--- 10. Bob Deploys a New Sphere: Quantum Computing Sphere (Use Case 2) ---");
  const bobSphereTx = await master.connect(bob).createSphere(
    "Quantum Computing & Post-Quantum Cryptography Sphere",
    "Advancing quantum resistant algorithms, zk-SNARKs, and post-quantum encryption standards.",
    "AI & Innovation",
    "#quantum #zk #crypto"
  );
  await bobSphereTx.wait();
  const allSpheresAfter = await master.getAllSpheres();
  const bobSphereAddress = allSpheresAfter[allSpheresAfter.length - 1];
  const bobSphere = SphereFactory.attach(bobSphereAddress);

  console.log(`[✓] Bob successfully launched new Sphere at: ${bobSphereAddress}`);
  console.log(`[✓] Sphere Owner/Creator: ${await bobSphere.creator()}`);
  console.log(`[✓] Bob auto-joined as founder. Members count: ${await bobSphere.getMemberCount()}\n`);

  // Step 11: Master DAO-Wide Governance Proposal (Outside Spheres)
  console.log("--- 11. DAO-Wide Governance Proposal (Outside Spheres) ---");
  // Fund Master contract with 500 MVT
  await mvtToken.transfer(masterAddress, hre.ethers.parseEther("500"));

  const masterPropTx = await master.connect(bob).createMasterProposal(
    "Movement Ecosystem Global Growth Initiative",
    "Allocate 100 MVT global foundation grant to onboard 10 new Web3 hackathon teams.",
    charlie.address,
    0,
    "0x",
    hre.ethers.parseEther("100"),
    10 // 10 seconds
  );
  await masterPropTx.wait();
  const masterPropId = await master.getMasterProposalCount();
  console.log(`[✓] Created Master DAO Proposal #${masterPropId}`);

  // Bob and Charlie vote with their MVT token weights
  await master.connect(bob).voteMasterProposal(masterPropId, true);
  await master.connect(charlie).voteMasterProposal(masterPropId, true);
  console.log(`[✓] Bob and Charlie cast MVT-weighted votes`);

  // Fast forward & execute master proposal
  await hre.network.provider.send("evm_increaseTime", [15]);
  await hre.network.provider.send("evm_mine");

  const charlieBalBefore = await mvtToken.balanceOf(charlie.address);
  await master.connect(bob).executeMasterProposal(masterPropId);
  const charlieBalAfter = await mvtToken.balanceOf(charlie.address);

  console.log(`[✓] Master Proposal #${masterPropId} Executed!`);
  console.log(`[✓] Charlie received global initiative grant of ${hre.ethers.formatEther(charlieBalAfter - charlieBalBefore)} MVT\n`);

  console.log("========================================================================");
  console.log("   ALL BOB USE CASES & SPECIFICATIONS DEMONSTRATED SUCCESSFULLY!");
  console.log("========================================================================");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
