/**
 * @file MovementCompanionSDK.js
 * @notice Client SDK for interacting with The Movement Companion DApp smart contracts.
 */

const { ethers } = require("ethers");

class MovementCompanionSDK {
  /**
   * @param {Object} options
   * @param {ethers.Provider} options.provider - Ethers provider
   * @param {ethers.Signer} [options.signer] - Optional ethers signer
   * @param {string} options.masterAddress - MovementCompanionMaster contract address
   * @param {string} options.mvtTokenAddress - MovementToken contract address
   * @param {Object} options.masterAbi - MovementCompanionMaster ABI
   * @param {Object} options.sphereAbi - MovementSphere ABI
   * @param {Object} options.tokenAbi - MovementToken ABI
   */
  constructor({
    provider,
    signer,
    masterAddress,
    mvtTokenAddress,
    masterAbi,
    sphereAbi,
    tokenAbi,
  }) {
    if (!provider && !signer) {
      throw new Error("Provider or Signer must be provided to MovementCompanionSDK");
    }
    this.provider = provider || (signer ? signer.provider : null);
    this.signer = signer || null;
    this.masterAddress = masterAddress;
    this.mvtTokenAddress = mvtTokenAddress;
    this.masterAbi = masterAbi;
    this.sphereAbi = sphereAbi;
    this.tokenAbi = tokenAbi;

    const runner = this.signer || this.provider;
    if (this.masterAddress && this.masterAbi) {
      this.masterContract = new ethers.Contract(this.masterAddress, this.masterAbi, runner);
    }
    if (this.mvtTokenAddress && this.tokenAbi) {
      this.tokenContract = new ethers.Contract(this.mvtTokenAddress, this.tokenAbi, runner);
    }
  }

  /**
   * Connect a signer to the SDK instance.
   * @param {ethers.Signer} signer
   */
  connect(signer) {
    return new MovementCompanionSDK({
      provider: signer.provider || this.provider,
      signer: signer,
      masterAddress: this.masterAddress,
      mvtTokenAddress: this.mvtTokenAddress,
      masterAbi: this.masterAbi,
      sphereAbi: this.sphereAbi,
      tokenAbi: this.tokenAbi,
    });
  }

  /**
   * Instantiate a Sphere contract wrapper.
   * @param {string} sphereAddress
   */
  getSphereContract(sphereAddress) {
    const runner = this.signer || this.provider;
    return new ethers.Contract(sphereAddress, this.sphereAbi, runner);
  }

  /* =========================================================================
   * Master Contract Operations
   * ========================================================================= */

  async getSphereCount() {
    return await this.masterContract.getSphereCount();
  }

  async getAllSpheres() {
    return await this.masterContract.getAllSpheres();
  }

  async getAllSpheresSummary() {
    return await this.masterContract.getAllSpheresSummary();
  }

  async getSphereSummary(sphereAddress) {
    return await this.masterContract.getSphereSummary(sphereAddress);
  }

  async findSpheresByCategory(category) {
    return await this.masterContract.findSpheresByCategory(category);
  }

  async createSphere(name, description, category, tags) {
    if (!this.signer) throw new Error("Signer required to create a Sphere");
    const tx = await this.masterContract.createSphere(name, description, category, tags);
    const receipt = await tx.wait();
    
    // Extract SphereCreated event
    const event = receipt.logs
      .map((log) => {
        try {
          return this.masterContract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((parsed) => parsed && parsed.name === "SphereCreated");

    return {
      receipt,
      sphereAddress: event ? event.args.sphereAddress : null,
      txHash: tx.hash,
    };
  }

  async createMasterProposal(title, description, target, value, data, mvtAmount, votingDuration) {
    if (!this.signer) throw new Error("Signer required to create a Master Proposal");
    const tx = await this.masterContract.createMasterProposal(
      title,
      description,
      target,
      value,
      data,
      mvtAmount,
      votingDuration
    );
    const receipt = await tx.wait();
    return { receipt, txHash: tx.hash };
  }

  async voteMasterProposal(proposalId, support) {
    if (!this.signer) throw new Error("Signer required to vote");
    const tx = await this.masterContract.voteMasterProposal(proposalId, support);
    return await tx.wait();
  }

  async executeMasterProposal(proposalId) {
    if (!this.signer) throw new Error("Signer required to execute proposal");
    const tx = await this.masterContract.executeMasterProposal(proposalId);
    return await tx.wait();
  }

  async getMasterProposal(proposalId) {
    return await this.masterContract.getMasterProposal(proposalId);
  }

  async getMasterProposalCount() {
    return await this.masterContract.getMasterProposalCount();
  }

  /* =========================================================================
   * Sphere Contract Operations
   * ========================================================================= */

  async joinSphere(sphereAddress) {
    if (!this.signer) throw new Error("Signer required to join a Sphere");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.joinSphere();
    return await tx.wait();
  }

  async leaveSphere(sphereAddress) {
    if (!this.signer) throw new Error("Signer required to leave a Sphere");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.leaveSphere();
    return await tx.wait();
  }

  async isMember(sphereAddress, account) {
    const sphere = this.getSphereContract(sphereAddress);
    return await sphere.isMember(account);
  }

  async getMembers(sphereAddress) {
    const sphere = this.getSphereContract(sphereAddress);
    return await sphere.getMembers();
  }

  async getMemberCount(sphereAddress) {
    const sphere = this.getSphereContract(sphereAddress);
    return await sphere.getMemberCount();
  }

  async donateMVT(sphereAddress, amount) {
    if (!this.signer) throw new Error("Signer required to donate MVT");
    const sphere = this.getSphereContract(sphereAddress);
    
    // Auto check allowance and approve if necessary
    const signerAddress = await this.signer.getAddress();
    const currentAllowance = await this.tokenContract.allowance(signerAddress, sphereAddress);
    if (currentAllowance < amount) {
      const approveTx = await this.tokenContract.approve(sphereAddress, amount);
      await approveTx.wait();
    }

    const tx = await sphere.donateMVT(amount);
    return await tx.wait();
  }

  async donateETH(sphereAddress, ethAmount) {
    if (!this.signer) throw new Error("Signer required to donate ETH");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.donateETH({ value: ethAmount });
    return await tx.wait();
  }

  async tipMemberDirect(sphereAddress, recipient, amount, reason) {
    if (!this.signer) throw new Error("Signer required to tip member");
    const sphere = this.getSphereContract(sphereAddress);

    // Approve sphere contract to transfer MVT to recipient on behalf of signer
    const signerAddress = await this.signer.getAddress();
    const currentAllowance = await this.tokenContract.allowance(signerAddress, sphereAddress);
    if (currentAllowance < amount) {
      const approveTx = await this.tokenContract.approve(sphereAddress, amount);
      await approveTx.wait();
    }

    const tx = await sphere.tipMemberDirect(recipient, amount, reason);
    return await tx.wait();
  }

  async tipMemberETH(sphereAddress, recipient, ethValue, reason) {
    if (!this.signer) throw new Error("Signer required to tip member ETH");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.tipMemberETH(recipient, reason, { value: ethValue });
    return await tx.wait();
  }

  async createSphereProposal(sphereAddress, title, description, target, value, data, mvtAmount, votingDuration) {
    if (!this.signer) throw new Error("Signer required to create a proposal");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.createProposal(
      title,
      description,
      target,
      value,
      data,
      mvtAmount,
      votingDuration
    );
    const receipt = await tx.wait();
    return { receipt, txHash: tx.hash };
  }

  async voteSphereProposal(sphereAddress, proposalId, support) {
    if (!this.signer) throw new Error("Signer required to vote");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.castVote(proposalId, support);
    return await tx.wait();
  }

  async executeSphereProposal(sphereAddress, proposalId) {
    if (!this.signer) throw new Error("Signer required to execute proposal");
    const sphere = this.getSphereContract(sphereAddress);
    const tx = await sphere.executeProposal(proposalId);
    return await tx.wait();
  }

  async getProposal(sphereAddress, proposalId) {
    const sphere = this.getSphereContract(sphereAddress);
    return await sphere.getProposal(proposalId);
  }

  async getTreasuryBalances(sphereAddress) {
    const sphere = this.getSphereContract(sphereAddress);
    return await sphere.getTreasuryBalances();
  }

  /* =========================================================================
   * Token Utilities
   * ========================================================================= */

  async getMVTBalance(account) {
    return await this.tokenContract.balanceOf(account);
  }

  async approveMVT(spender, amount) {
    if (!this.signer) throw new Error("Signer required to approve MVT");
    const tx = await this.tokenContract.approve(spender, amount);
    return await tx.wait();
  }
}

module.exports = { MovementCompanionSDK };
