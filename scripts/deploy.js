const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("----------------------------------------------------");
  console.log("Deploying The Movement Companion DApp Contracts...");
  console.log("----------------------------------------------------");

  const [deployer, user1, user2] = await hre.ethers.getSigners();
  console.log(`Deployer Address: ${deployer.address}`);

  // 1. Deploy MovementToken (MVT)
  const MovementTokenFactory = await hre.ethers.getContractFactory("MovementToken");
  const mvtToken = await MovementTokenFactory.deploy(
    "The Movement Token",
    "MVT",
    deployer.address
  );
  await mvtToken.waitForDeployment();
  const mvtAddress = await mvtToken.getAddress();
  console.log(`✓ MovementToken (MVT) deployed to: ${mvtAddress}`);

  // 2. Deploy MovementCompanionMaster
  const MovementCompanionMasterFactory = await hre.ethers.getContractFactory("MovementCompanionMaster");
  const master = await MovementCompanionMasterFactory.deploy(mvtAddress);
  await master.waitForDeployment();
  const masterAddress = await master.getAddress();
  console.log(`✓ MovementCompanionMaster deployed to: ${masterAddress}`);

  // 3. Deploy Initial Default Spheres via Master Factory
  console.log("\nDeploying default starter Spheres...");

  const tx1 = await master.createSphere(
    "AI Research & Autonomous Agents Sphere",
    "Dedicated community researching decentralized AI agents, on-chain autonomous systems, and machine intelligence governance.",
    "AI & Innovation",
    "#ai #agents #machine-learning"
  );
  const rc1 = await tx1.wait();
  console.log("✓ Created AI Research & Autonomous Agents Sphere");

  const tx2 = await master.createSphere(
    "Decentralized Governance & Spheres Protocol",
    "Fostering grassroots proposal frameworks, decentralized budgeting, and participatory democracy.",
    "Governance",
    "#dao #governance #voting"
  );
  const rc2 = await tx2.wait();
  console.log("✓ Created Decentralized Governance Sphere");

  const tx3 = await master.createSphere(
    "Regenerative Ecology & Public Goods",
    "Coordinating quadratic funding, open-source ecology initiatives, and carbon offset governance.",
    "Public Goods",
    "#climate #publicgoods #sustainability"
  );
  const rc3 = await tx3.wait();
  console.log("✓ Created Regenerative Ecology Sphere");

  // 4. Distribute some MVT to test accounts if available
  if (user1) {
    const fundAmount = hre.ethers.parseEther("5000");
    await mvtToken.transfer(user1.address, fundAmount);
    console.log(`✓ Funded user1 (${user1.address}) with 5,000 MVT`);
  }
  if (user2) {
    const fundAmount = hre.ethers.parseEther("5000");
    await mvtToken.transfer(user2.address, fundAmount);
    console.log(`✓ Funded user2 (${user2.address}) with 5,000 MVT`);
  }

  // 5. Output config for DApp frontend
  const config = {
    network: hre.network.name,
    chainId: hre.network.config.chainId || 31337,
    masterAddress: masterAddress,
    mvtTokenAddress: mvtAddress,
    deployedAt: new Date().toISOString(),
  };

  const configPath = path.join(__dirname, "..", "dapp", "contracts-config.json");
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log(`\n✓ Config written to ${configPath}`);
  console.log("----------------------------------------------------");
  console.log("Deployment Complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
