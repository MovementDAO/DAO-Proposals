const { expect } = require("chai");
const { ethers } = require("hardhat");
const { MovementCompanionSDK } = require("../sdk/MovementCompanionSDK");

describe("Movement Companion DApp - Full Stack Verification Suite", function () {
  let deployer, bob, alice, charlie, dave;
  let mvtToken, master;
  let masterAddress, mvtAddress;

  beforeEach(async function () {
    [deployer, bob, alice, charlie, dave] = await ethers.getSigners();

    // 1. Deploy MovementToken (MVT)
    const TokenFactory = await ethers.getContractFactory("MovementToken");
    mvtToken = await TokenFactory.deploy("The Movement Token", "MVT", deployer.address);
    await mvtToken.waitForDeployment();
    mvtAddress = await mvtToken.getAddress();

    // 2. Deploy MovementCompanionMaster
    const MasterFactory = await ethers.getContractFactory("MovementCompanionMaster");
    master = await MasterFactory.deploy(mvtAddress);
    await master.waitForDeployment();
    masterAddress = await master.getAddress();

    // 3. Seed accounts with MVT
    await mvtToken.transfer(bob.address, ethers.parseEther("10000"));
    await mvtToken.transfer(alice.address, ethers.parseEther("5000"));
    await mvtToken.transfer(charlie.address, ethers.parseEther("5000"));
  });

  describe("1. MovementToken (MVT) Mechanics", function () {
    it("should initialize with 3M total supply and correct metadata", async function () {
      expect(await mvtToken.name()).to.equal("The Movement Token");
      expect(await mvtToken.symbol()).to.equal("MVT");
      expect(await mvtToken.decimals()).to.equal(18);
      expect(await mvtToken.totalSupply()).to.equal(ethers.parseEther("3000000"));
    });

    it("should allow owner to mint and token holders to burn", async function () {
      await mvtToken.connect(deployer).mint(dave.address, ethers.parseEther("100"));
      expect(await mvtToken.balanceOf(dave.address)).to.equal(ethers.parseEther("100"));

      await mvtToken.connect(dave).burn(ethers.parseEther("40"));
      expect(await mvtToken.balanceOf(dave.address)).to.equal(ethers.parseEther("60"));
    });

    it("should revert when non-owner attempts to mint", async function () {
      await expect(
        mvtToken.connect(bob).mint(bob.address, ethers.parseEther("100"))
      ).to.be.revertedWithCustomError(mvtToken, "OwnableUnauthorizedAccount");
    });
  });

  describe("2. Master Contract Registry & Factory", function () {
    it("should deploy and register a new Sphere via factory", async function () {
      const tx = await master.connect(bob).createSphere(
        "AI Innovation Sphere",
        "Artificial intelligence and autonomous agent governance",
        "AI & Innovation",
        "#ai #agents"
      );
      const rc = await tx.wait();

      expect(await master.getSphereCount()).to.equal(1);
      const sphereAddress = await master.getSphereAtIndex(0);
      expect(await master.isRegisteredSphere(sphereAddress)).to.be.true;

      const SphereFactory = await ethers.getContractFactory("MovementSphere");
      const sphere = SphereFactory.attach(sphereAddress);

      expect(await sphere.name()).to.equal("AI Innovation Sphere");
      expect(await sphere.creator()).to.equal(bob.address);
      expect(await sphere.isMember(bob.address)).to.be.true;
      expect(await sphere.getMemberCount()).to.equal(1);
    });

    it("should reject creating sphere with empty name", async function () {
      await expect(
        master.connect(bob).createSphere("", "Description", "AI", "#tag")
      ).to.be.revertedWith("MovementMaster: Sphere name required");
    });

    it("should allow retrieving sphere summaries and batch summaries", async function () {
      await master.connect(bob).createSphere("Sphere 1", "Desc 1", "AI", "#tag1");
      await master.connect(alice).createSphere("Sphere 2", "Desc 2", "DeFi", "#tag2");

      const count = await master.getSphereCount();
      expect(count).to.equal(2);

      const summaries = await master.getAllSpheresSummary();
      expect(summaries.length).to.equal(2);
      expect(summaries[0].name).to.equal("Sphere 1");
      expect(summaries[0].creator).to.equal(bob.address);
      expect(summaries[1].name).to.equal("Sphere 2");
      expect(summaries[1].creator).to.equal(alice.address);
    });

    it("should filter spheres by category", async function () {
      await master.connect(bob).createSphere("AI Sphere 1", "Desc", "AI & Innovation", "#ai");
      await master.connect(alice).createSphere("Governance Sphere", "Desc", "Governance", "#dao");
      await master.connect(bob).createSphere("AI Sphere 2", "Desc", "AI & Innovation", "#ml");

      const aiSpheres = await master.findSpheresByCategory("AI & Innovation");
      expect(aiSpheres.length).to.equal(2);

      const govSpheres = await master.findSpheresByCategory("Governance");
      expect(govSpheres.length).to.equal(1);
    });

    it("should allow registering an independently deployed sphere", async function () {
      const SphereFactory = await ethers.getContractFactory("MovementSphere");
      const indepSphere = await SphereFactory.connect(charlie).deploy(
        "Indep Sphere",
        "Independent sphere",
        "Public Goods",
        "#publicgoods",
        charlie.address,
        masterAddress,
        mvtAddress
      );
      await indepSphere.waitForDeployment();
      const indepAddress = await indepSphere.getAddress();

      await master.connect(charlie).registerSphere(indepAddress);
      expect(await master.isRegisteredSphere(indepAddress)).to.be.true;
      expect(await master.getSphereCount()).to.equal(1);

      // Revert on duplicate registration
      await expect(
        master.connect(charlie).registerSphere(indepAddress)
      ).to.be.revertedWith("MovementMaster: Sphere already registered");
    });
  });

  describe("3. Sphere Membership Lifecycle", function () {
    let sphere;
    let sphereAddress;

    beforeEach(async function () {
      const tx = await master.connect(bob).createSphere(
        "AI Innovation Sphere",
        "AI Agents",
        "AI & Innovation",
        "#ai"
      );
      await tx.wait();
      sphereAddress = await master.getSphereAtIndex(0);
      const SphereFactory = await ethers.getContractFactory("MovementSphere");
      sphere = SphereFactory.attach(sphereAddress);
    });

    it("should allow a user to join and leave a sphere", async function () {
      expect(await sphere.isMember(alice.address)).to.be.false;

      await expect(sphere.connect(alice).joinSphere())
        .to.emit(sphere, "MemberJoined")
        .withArgs(alice.address, (val) => val > 0);

      expect(await sphere.isMember(alice.address)).to.be.true;
      expect(await sphere.getMemberCount()).to.equal(2);

      const members = await sphere.getMembers();
      expect(members).to.include(bob.address);
      expect(members).to.include(alice.address);

      // Leave sphere
      await expect(sphere.connect(alice).leaveSphere())
        .to.emit(sphere, "MemberLeft")
        .withArgs(alice.address, (val) => val > 0);

      expect(await sphere.isMember(alice.address)).to.be.false;
      expect(await sphere.getMemberCount()).to.equal(1);
    });

    it("should revert if user tries to join an already joined sphere", async function () {
      await sphere.connect(alice).joinSphere();
      await expect(sphere.connect(alice).joinSphere()).to.be.revertedWith(
        "MovementSphere: Already a member"
      );
    });

    it("should revert if non-member tries to leave", async function () {
      await expect(sphere.connect(dave).leaveSphere()).to.be.revertedWith(
        "MovementSphere: Caller is not a sphere member"
      );
    });
  });

  describe("4. Sphere Treasury Donations & Direct Tipping", function () {
    let sphere, sphereAddress;

    beforeEach(async function () {
      const tx = await master.connect(bob).createSphere(
        "AI Innovation Sphere",
        "AI Agents",
        "AI & Innovation",
        "#ai"
      );
      await tx.wait();
      sphereAddress = await master.getSphereAtIndex(0);
      const SphereFactory = await ethers.getContractFactory("MovementSphere");
      sphere = SphereFactory.attach(sphereAddress);
      await sphere.connect(alice).joinSphere();
    });

    it("should accept MVT token donations and track balances", async function () {
      const donation = ethers.parseEther("100");
      await mvtToken.connect(bob).approve(sphereAddress, donation);

      await expect(sphere.connect(bob).donateMVT(donation))
        .to.emit(sphere, "DonationReceived")
        .withArgs(bob.address, donation, 0);

      const [mvtBal, ethBal] = await sphere.getTreasuryBalances();
      expect(mvtBal).to.equal(donation);
      expect(ethBal).to.equal(0);
      expect(await sphere.totalMVTDonated()).to.equal(donation);
      expect(await sphere.mvtDonatedBy(bob.address)).to.equal(donation);
    });

    it("should accept ETH donations", async function () {
      const ethDonation = ethers.parseEther("1.5");
      await expect(sphere.connect(bob).donateETH({ value: ethDonation }))
        .to.emit(sphere, "DonationReceived")
        .withArgs(bob.address, 0, ethDonation);

      const [, ethBal] = await sphere.getTreasuryBalances();
      expect(ethBal).to.equal(ethDonation);
      expect(await sphere.totalETHDonated()).to.equal(ethDonation);
    });

    it("should allow tipping a valuable member directly with MVT", async function () {
      const tipAmount = ethers.parseEther("25");
      await mvtToken.connect(bob).approve(sphereAddress, tipAmount);

      const aliceBalBefore = await mvtToken.balanceOf(alice.address);

      await expect(
        sphere.connect(bob).tipMemberDirect(
          alice.address,
          tipAmount,
          "Great implementation of AI agent memory model"
        )
      )
        .to.emit(sphere, "MemberTipped")
        .withArgs(bob.address, alice.address, tipAmount, true, "Great implementation of AI agent memory model");

      const aliceBalAfter = await mvtToken.balanceOf(alice.address);
      expect(aliceBalAfter - aliceBalBefore).to.equal(tipAmount);
      expect(await sphere.tipsGivenMVT(bob.address)).to.equal(tipAmount);
      expect(await sphere.tipsReceivedMVT(alice.address)).to.equal(tipAmount);
    });

    it("should revert self-tipping or zero recipient", async function () {
      const tipAmount = ethers.parseEther("10");
      await mvtToken.connect(bob).approve(sphereAddress, tipAmount);

      await expect(
        sphere.connect(bob).tipMemberDirect(bob.address, tipAmount, "Self tip")
      ).to.be.revertedWith("MovementSphere: Cannot tip oneself");

      await expect(
        sphere.connect(bob).tipMemberDirect(ethers.ZeroAddress, tipAmount, "Zero tip")
      ).to.be.revertedWith("MovementSphere: Invalid recipient address");
    });
  });

  describe("5. Sphere Internal Governance Proposals", function () {
    let sphere, sphereAddress;

    beforeEach(async function () {
      const tx = await master.connect(bob).createSphere(
        "AI Innovation Sphere",
        "AI Agents",
        "AI & Innovation",
        "#ai"
      );
      await tx.wait();
      sphereAddress = await master.getSphereAtIndex(0);
      const SphereFactory = await ethers.getContractFactory("MovementSphere");
      sphere = SphereFactory.attach(sphereAddress);

      // Alice & Charlie join
      await sphere.connect(alice).joinSphere();
      await sphere.connect(charlie).joinSphere();

      // Bob donates 200 MVT to sphere treasury
      await mvtToken.connect(bob).approve(sphereAddress, ethers.parseEther("200"));
      await sphere.connect(bob).donateMVT(ethers.parseEther("200"));
    });

    it("should create, vote on, and execute a treasury grant proposal", async function () {
      const grantAmount = ethers.parseEther("50");
      const duration = 12; // 12 seconds

      const tx = await sphere.connect(bob).createProposal(
        "Open-Source AI Compute Grant",
        "Fund GPU hours for open source AI benchmark testing",
        alice.address,
        0,
        "0x",
        grantAmount,
        duration
      );
      await expect(tx).to.emit(sphere, "ProposalCreated");

      const propId = await sphere.proposalCount();
      expect(propId).to.equal(1);

      // Voting
      await expect(sphere.connect(bob).castVote(propId, true))
        .to.emit(sphere, "VoteCast")
        .withArgs(propId, bob.address, true, 1);

      await expect(sphere.connect(alice).castVote(propId, true))
        .to.emit(sphere, "VoteCast")
        .withArgs(propId, alice.address, true, 1);

      await expect(sphere.connect(charlie).castVote(propId, false))
        .to.emit(sphere, "VoteCast")
        .withArgs(propId, charlie.address, false, 1);

      // Cannot execute before endTime
      await expect(sphere.connect(bob).executeProposal(propId)).to.be.revertedWith(
        "MovementSphere: Voting still active"
      );

      // Fast forward time past endTime
      await ethers.provider.send("evm_increaseTime", [15]);
      await ethers.provider.send("evm_mine");

      const aliceBalBefore = await mvtToken.balanceOf(alice.address);
      await expect(sphere.connect(bob).executeProposal(propId))
        .to.emit(sphere, "ProposalExecuted")
        .withArgs(propId);

      const aliceBalAfter = await mvtToken.balanceOf(alice.address);
      expect(aliceBalAfter - aliceBalBefore).to.equal(grantAmount);

      const [remainingMVT] = await sphere.getTreasuryBalances();
      expect(remainingMVT).to.equal(ethers.parseEther("150"));
    });

    it("should prevent duplicate voting and non-member voting", async function () {
      await sphere.connect(bob).createProposal(
        "Test Proposal",
        "Desc",
        ethers.ZeroAddress,
        0,
        "0x",
        0,
        15
      );

      await sphere.connect(bob).castVote(1, true);
      await expect(sphere.connect(bob).castVote(1, true)).to.be.revertedWith(
        "MovementSphere: Already voted on proposal"
      );

      // Dave is not a member
      await expect(sphere.connect(dave).castVote(1, true)).to.be.revertedWith(
        "MovementSphere: Caller is not a sphere member"
      );
    });

    it("should revert execution if proposal was rejected by vote tally", async function () {
      await sphere.connect(bob).createProposal(
        "Disputed Proposal",
        "Desc",
        ethers.ZeroAddress,
        0,
        "0x",
        0,
        15
      );

      // 1 For, 2 Against
      await sphere.connect(bob).castVote(1, true);
      await sphere.connect(alice).castVote(1, false);
      await sphere.connect(charlie).castVote(1, false);

      await ethers.provider.send("evm_increaseTime", [20]);
      await ethers.provider.send("evm_mine");

      await expect(sphere.connect(bob).executeProposal(1)).to.be.revertedWith(
        "MovementSphere: Proposal did not pass"
      );
    });
    it("should allow tipping a member with ETH", async function () {
      const tipETH = ethers.parseEther("0.5");
      const aliceBalBefore = await ethers.provider.getBalance(alice.address);

      await expect(
        sphere.connect(bob).tipMemberETH(alice.address, "Great smart contract testing", { value: tipETH })
      )
        .to.emit(sphere, "MemberTipped")
        .withArgs(bob.address, alice.address, tipETH, false, "Great smart contract testing");

      const aliceBalAfter = await ethers.provider.getBalance(alice.address);
      expect(aliceBalAfter - aliceBalBefore).to.equal(tipETH);
      expect(await sphere.tipsGivenETH(bob.address)).to.equal(tipETH);
      expect(await sphere.tipsReceivedETH(alice.address)).to.equal(tipETH);
    });

    it("should allow canceling unexecuted proposal by proposer or creator", async function () {
      await sphere.connect(bob).createProposal(
        "Proposal to Cancel",
        "Desc",
        ethers.ZeroAddress,
        0,
        "0x",
        0,
        30
      );

      // Non-proposer/non-creator cannot cancel
      await expect(
        sphere.connect(alice).cancelProposal(1)
      ).to.be.revertedWith("MovementSphere: Unauthorized to cancel proposal");

      // Proposer cancels
      await expect(sphere.connect(bob).cancelProposal(1))
        .to.emit(sphere, "ProposalCanceled")
        .withArgs(1);

      // Cannot vote on canceled proposal
      await expect(sphere.connect(alice).castVote(1, true)).to.be.revertedWith(
        "MovementSphere: Proposal is canceled"
      );
    });
  });

  describe("6. Master DAO-Wide Governance (Outside Spheres)", function () {
    beforeEach(async function () {
      // Fund Master contract with 1000 MVT
      await mvtToken.transfer(masterAddress, ethers.parseEther("1000"));
    });

    it("should allow MVT holders to create and pass DAO-wide proposals", async function () {
      const grantAmount = ethers.parseEther("200");
      const tx = await master.connect(bob).createMasterProposal(
        "Ecosystem Hackathon Grant",
        "Global grant to organize hackathons",
        dave.address,
        0,
        "0x",
        grantAmount,
        15
      );
      await expect(tx).to.emit(master, "MasterProposalCreated");

      const propId = await master.getMasterProposalCount();
      expect(propId).to.equal(1);

      // Bob votes with 10,000 MVT weight
      await expect(master.connect(bob).voteMasterProposal(propId, true))
        .to.emit(master, "MasterVoteCast")
        .withArgs(propId, bob.address, true, ethers.parseEther("10000"));

      // Charlie votes with 5,000 MVT weight
      await master.connect(charlie).voteMasterProposal(propId, true);

      // Fast forward
      await ethers.provider.send("evm_increaseTime", [20]);
      await ethers.provider.send("evm_mine");

      const daveBalBefore = await mvtToken.balanceOf(dave.address);
      await expect(master.connect(bob).executeMasterProposal(propId))
        .to.emit(master, "MasterProposalExecuted")
        .withArgs(propId);

      const daveBalAfter = await mvtToken.balanceOf(dave.address);
      expect(daveBalAfter - daveBalBefore).to.equal(grantAmount);
    });

    it("should allow canceling a Master proposal", async function () {
      await master.connect(bob).createMasterProposal(
        "Propose to Cancel",
        "Desc",
        ethers.ZeroAddress,
        0,
        "0x",
        0,
        30
      );

      // Alice is not proposer or owner
      await expect(
        master.connect(alice).cancelMasterProposal(1)
      ).to.be.revertedWith("MovementMaster: Unauthorized");

      await expect(master.connect(bob).cancelMasterProposal(1))
        .to.emit(master, "MasterProposalCanceled")
        .withArgs(1);
    });

    it("should reject master proposal creation from address with 0 MVT", async function () {
      await expect(
        master.connect(dave).createMasterProposal(
          "Zero Balance Proposal",
          "Desc",
          ethers.ZeroAddress,
          0,
          "0x",
          0,
          15
        )
      ).to.be.revertedWith("MovementMaster: Must hold MVT to propose");
    });
  });

  describe("7. MovementCompanionSDK End-to-End Client Testing", function () {
    it("should execute complete workflows via JavaScript SDK", async function () {
      const MasterArtifact = await ethers.getContractFactory("MovementCompanionMaster");
      const SphereArtifact = await ethers.getContractFactory("MovementSphere");
      const TokenArtifact = await ethers.getContractFactory("MovementToken");

      const sdk = new MovementCompanionSDK({
        provider: ethers.provider,
        signer: bob,
        masterAddress: masterAddress,
        mvtTokenAddress: mvtAddress,
        masterAbi: MasterArtifact.interface.fragments,
        sphereAbi: SphereArtifact.interface.fragments,
        tokenAbi: TokenArtifact.interface.fragments,
      });

      // 1. Create sphere via SDK
      const { sphereAddress } = await sdk.createSphere(
        "SDK Test Sphere",
        "Created via SDK",
        "AI & Innovation",
        "#sdk"
      );
      expect(sphereAddress).to.be.properAddress;

      // 2. Query spheres summary
      const summaries = await sdk.getAllSpheresSummary();
      expect(summaries.length).to.equal(1);
      expect(summaries[0].name).to.equal("SDK Test Sphere");

      // 3. Alice joins via SDK
      const aliceSdk = sdk.connect(alice);
      await aliceSdk.joinSphere(sphereAddress);
      expect(await aliceSdk.isMember(sphereAddress, alice.address)).to.be.true;

      // 4. Bob donates MVT via SDK
      await sdk.donateMVT(sphereAddress, ethers.parseEther("50"));
      const [treasuryMVT] = await sdk.getTreasuryBalances(sphereAddress);
      expect(treasuryMVT).to.equal(ethers.parseEther("50"));

      // 5. Bob tips Alice via SDK
      const aliceBalBefore = await sdk.getMVTBalance(alice.address);
      await sdk.tipMemberDirect(
        sphereAddress,
        alice.address,
        ethers.parseEther("10"),
        "SDK tip test"
      );
      const aliceBalAfter = await sdk.getMVTBalance(alice.address);
      expect(aliceBalAfter - aliceBalBefore).to.equal(ethers.parseEther("10"));

      // 6. Create, Vote, Execute Proposal via SDK
      await sdk.createSphereProposal(
        sphereAddress,
        "SDK Proposal",
        "Description",
        alice.address,
        0,
        "0x",
        ethers.parseEther("15"),
        10
      );

      await sdk.voteSphereProposal(sphereAddress, 1, true);
      await aliceSdk.voteSphereProposal(sphereAddress, 1, true);

      await ethers.provider.send("evm_increaseTime", [15]);
      await ethers.provider.send("evm_mine");

      await sdk.executeSphereProposal(sphereAddress, 1);
      const [finalMVT] = await sdk.getTreasuryBalances(sphereAddress);
      expect(finalMVT).to.equal(ethers.parseEther("35"));
    });
  });
});
