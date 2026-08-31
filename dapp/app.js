/**
 * Movement Companion DApp - Frontend Controller
 */

// Contract Config placeholder (populated by deploy script or local fallback)
let CONFIG = {
  MASTER_ADDRESS: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  MVT_TOKEN_ADDRESS: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
};

let provider = null;
let signer = null;
let userAddress = null;
let masterContract = null;
let tokenContract = null;
let allSpheresCache = [];
let currentSelectedSphere = null;

// Minimal ABIs for UI
const MASTER_ABI = [
  "function getAllSpheresSummary() external view returns (tuple(address sphereAddress, string name, string description, string category, string tags, address creator, uint256 createdAt, uint256 memberCount, uint256 treasuryMVT, uint256 treasuryETH, uint256 proposalCount)[])",
  "function getSphereSummary(address sphereAddress) external view returns (tuple(address sphereAddress, string name, string description, string category, string tags, address creator, uint256 createdAt, uint256 memberCount, uint256 treasuryMVT, uint256 treasuryETH, uint256 proposalCount))",
  "function createSphere(string name, string description, string category, string tags) external returns (address)",
  "function getAllSpheres() external view returns (address[])",
  "function getMasterProposalCount() external view returns (uint256)",
  "function getMasterProposal(uint256 proposalId) external view returns (uint256 id, address proposer, string title, string desc, address target, uint256 value, uint256 mvtAmount, uint256 startTime, uint256 endTime, uint256 forVotes, uint256 againstVotes, bool executed, bool canceled, uint8 state)",
  "function voteMasterProposal(uint256 proposalId, bool support) external",
  "function executeMasterProposal(uint256 proposalId) external returns (bytes)",
  "function createMasterProposal(string title, string description, address target, uint256 value, bytes data, uint256 mvtAmount, uint256 votingDuration) external returns (uint256)"
];

const SPHERE_ABI = [
  "function name() external view returns (string)",
  "function description() external view returns (string)",
  "function category() external view returns (string)",
  "function tags() external view returns (string)",
  "function creator() external view returns (address)",
  "function isMember(address) external view returns (bool)",
  "function getMembers() external view returns (address[])",
  "function getMemberCount() external view returns (uint256)",
  "function joinSphere() external",
  "function leaveSphere() external",
  "function donateMVT(uint256 amount) external",
  "function donateETH() external payable",
  "function tipMemberDirect(address recipient, uint256 amount, string reason) external",
  "function tipMemberETH(address recipient, string reason) external payable",
  "function createProposal(string title, string description, address target, uint256 value, bytes data, uint256 mvtAmount, uint256 votingDuration) external returns (uint256)",
  "function castVote(uint256 proposalId, bool support) external",
  "function executeProposal(uint256 proposalId) external returns (bytes)",
  "function getProposal(uint256 proposalId) external view returns (uint256 id, address proposer, string title, string desc, address target, uint256 value, uint256 mvtAmount, uint256 startTime, uint256 endTime, uint256 forVotes, uint256 againstVotes, bool executed, bool canceled, uint8 state)",
  "function getProposalCount() external view returns (uint256)",
  "function getTreasuryBalances() external view returns (uint256 mvtBalance, uint256 ethBalance)"
];

const ERC20_ABI = [
  "function balanceOf(address) external view returns (uint256)",
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)"
];

// Initialize UI
document.addEventListener("DOMContentLoaded", async () => {
  setupTabs();
  setupEventListeners();
  loadConfig();
  await initEthers();
});

async function loadConfig() {
  try {
    const res = await fetch("contracts-config.json");
    if (res.ok) {
      const data = await res.json();
      CONFIG.MASTER_ADDRESS = data.masterAddress || CONFIG.MASTER_ADDRESS;
      CONFIG.MVT_TOKEN_ADDRESS = data.mvtTokenAddress || CONFIG.MVT_TOKEN_ADDRESS;
    }
  } catch (e) {
    console.log("Using default contract addresses:", CONFIG);
  }
}

function setupTabs() {
  const tabs = document.querySelectorAll(".nav-btn");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));

      tab.classList.add("active");
      const targetId = tab.getAttribute("data-tab");
      const target = document.getElementById(targetId);
      if (target) target.classList.add("active");

      if (targetId === "browse-tab") loadSpheres();
      if (targetId === "governance-tab") loadMasterGovernance();
      if (targetId === "tipping-tab") populateTippingSphereSelect();
    });
  });

  const backBtn = document.getElementById("back-to-browse-btn");
  if (backBtn) {
    backBtn.addEventListener("click", () => {
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      document.getElementById("browse-tab").classList.add("active");
      document.querySelector('[data-tab="browse-tab"]').classList.add("active");
      loadSpheres();
    });
  }
}

function setupEventListeners() {
  document.getElementById("connect-wallet-btn").addEventListener("click", connectWallet);
  document.getElementById("refresh-spheres-btn").addEventListener("click", loadSpheres);
  document.getElementById("search-input").addEventListener("input", filterSpheres);
  document.getElementById("category-filter").addEventListener("change", filterSpheres);

  // Create Sphere form
  document.getElementById("create-sphere-form").addEventListener("submit", handleCreateSphere);

  // Direct Tip form
  document.getElementById("direct-tip-form").addEventListener("submit", handleDirectTip);
}

async function initEthers() {
  if (window.ethereum) {
    provider = new ethers.BrowserProvider(window.ethereum);
    try {
      const accounts = await provider.listAccounts();
      if (accounts.length > 0) {
        signer = await provider.getSigner();
        userAddress = await signer.getAddress();
        updateWalletUI(userAddress);
        await initContracts();
        await loadSpheres();
      }
    } catch (err) {
      console.warn("Could not auto-connect:", err);
    }
  } else {
    // Fallback to local RPC
    provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
    await initContracts();
    await loadSpheres();
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    showToast("MetaMask or Web3 wallet not detected. Please install an Ethereum wallet extension.", "error");
    return;
  }

  try {
    await window.ethereum.request({ method: "eth_requestAccounts" });
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();
    updateWalletUI(userAddress);
    await initContracts();
    await loadSpheres();
    showToast("Wallet connected successfully!", "success");
  } catch (error) {
    console.error("Connect wallet error:", error);
    showToast(`Failed to connect wallet: ${error.message}`, "error");
  }
}

function updateWalletUI(address) {
  const badge = document.getElementById("network-badge");
  badge.classList.remove("not-connected");
  badge.classList.add("connected");
  badge.textContent = `${address.slice(0, 6)}...${address.slice(-4)}`;

  const connectBtn = document.getElementById("connect-wallet-btn");
  connectBtn.textContent = "Connected";
  connectBtn.disabled = true;

  updateMVTBalance();
}

async function updateMVTBalance() {
  if (!tokenContract || !userAddress) return;
  try {
    const bal = await tokenContract.balanceOf(userAddress);
    const formatted = parseFloat(ethers.formatEther(bal)).toFixed(2);
    const balanceBadge = document.getElementById("mvt-balance-badge");
    balanceBadge.textContent = `${formatted} MVT`;
    balanceBadge.classList.remove("hidden");
  } catch (e) {
    console.error("Failed to fetch balance", e);
  }
}

async function initContracts() {
  const runner = signer || provider;
  if (!runner) return;
  masterContract = new ethers.Contract(CONFIG.MASTER_ADDRESS, MASTER_ABI, runner);
  tokenContract = new ethers.Contract(CONFIG.MVT_TOKEN_ADDRESS, ERC20_ABI, runner);
}

async function loadSpheres() {
  const grid = document.getElementById("spheres-grid");
  if (!masterContract) return;

  try {
    grid.innerHTML = '<div class="loading-spinner">Fetching active spheres...</div>';
    const rawSummaries = await masterContract.getAllSpheresSummary();
    allSpheresCache = rawSummaries.map((s) => ({
      address: s.sphereAddress,
      name: s.name,
      description: s.description,
      category: s.category,
      tags: s.tags,
      creator: s.creator,
      createdAt: Number(s.createdAt),
      memberCount: Number(s.memberCount),
      treasuryMVT: ethers.formatEther(s.treasuryMVT),
      treasuryETH: ethers.formatEther(s.treasuryETH),
      proposalCount: Number(s.proposalCount),
    }));

    renderSpheres(allSpheresCache);
  } catch (error) {
    console.error("Failed to load spheres:", error);
    grid.innerHTML = `<div class="card-form"><p>No spheres found or contract not yet deployed. Error: ${error.message}</p></div>`;
  }
}

function renderSpheres(spheres) {
  const grid = document.getElementById("spheres-grid");
  if (spheres.length === 0) {
    grid.innerHTML = '<p class="subtitle">No spheres match your search criteria.</p>';
    return;
  }

  grid.innerHTML = spheres
    .map((s) => `
      <div class="sphere-card">
        <div>
          <div class="sphere-card-header">
            <h3 class="sphere-card-title">${escapeHtml(s.name)}</h3>
            <span class="sphere-badge">${escapeHtml(s.category)}</span>
          </div>
          <p class="sphere-card-desc">${escapeHtml(s.description)}</p>
        </div>
        <div>
          <div class="sphere-card-meta">
            <span>👥 ${s.memberCount} Members</span>
            <span>💰 ${parseFloat(s.treasuryMVT).toFixed(1)} MVT</span>
          </div>
          <div class="sphere-card-actions">
            <button class="btn btn-secondary btn-full" onclick="viewSphereDetail('${s.address}')">View Details</button>
            <button class="btn btn-primary" onclick="joinSphereDirect('${s.address}')">Join</button>
          </div>
        </div>
      </div>
    `)
    .join("");
}

function filterSpheres() {
  const query = document.getElementById("search-input").value.toLowerCase();
  const category = document.getElementById("category-filter").value;

  const filtered = allSpheresCache.filter((s) => {
    const matchesQuery =
      s.name.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query) ||
      s.tags.toLowerCase().includes(query);
    const matchesCategory = category === "ALL" || s.category === category;
    return matchesQuery && matchesCategory;
  });

  renderSpheres(filtered);
}

window.viewSphereDetail = async function (sphereAddress) {
  currentSelectedSphere = sphereAddress;
  const runner = signer || provider;
  const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, runner);

  document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
  document.getElementById("sphere-detail-tab").classList.add("active");

  const container = document.getElementById("sphere-detail-container");
  container.innerHTML = '<div class="loading-spinner">Loading Sphere details...</div>';

  try {
    const summary = await masterContract.getSphereSummary(sphereAddress);
    const members = await sphere.getMembers();
    const isUserMember = userAddress ? await sphere.isMember(userAddress) : false;
    const proposalCount = Number(summary.proposalCount);

    let proposalsHtml = "";
    if (proposalCount === 0) {
      proposalsHtml = '<p class="subtitle">No proposals submitted in this Sphere yet.</p>';
    } else {
      for (let i = 1; i <= proposalCount; i++) {
        const p = await sphere.getProposal(i);
        proposalsHtml += renderProposalCard(sphereAddress, p, isUserMember);
      }
    }

    container.innerHTML = `
      <div class="detail-header-card">
        <div>
          <h2>${escapeHtml(summary.name)}</h2>
          <span class="sphere-badge">${escapeHtml(summary.category)}</span>
          <p class="subtitle" style="margin-top: 0.5rem;">${escapeHtml(summary.description)}</p>
          <div class="detail-stats">
            <div class="stat-item">
              <span class="stat-label">Members</span>
              <span class="stat-value">${summary.memberCount}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Treasury MVT</span>
              <span class="stat-value">${parseFloat(ethers.formatEther(summary.treasuryMVT)).toFixed(2)} MVT</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Creator</span>
              <span class="stat-value font-mono" style="font-size: 0.9rem;">${summary.creator.slice(0, 6)}...${summary.creator.slice(-4)}</span>
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 0.75rem; flex-direction: column;">
          ${
            isUserMember
              ? `<button class="btn btn-secondary" onclick="leaveSphereDirect('${sphereAddress}')">Leave Sphere</button>`
              : `<button class="btn btn-primary" onclick="joinSphereDirect('${sphereAddress}')">1-Click Join Sphere</button>`
          }
        </div>
      </div>

      <!-- Action Grid: Donate & Tip & Create Proposal -->
      <div class="detail-actions-grid">
        <!-- Donate MVT -->
        <div class="card-form">
          <h3>Donate MVT to Treasury</h3>
          <p class="subtitle">Support this Sphere's grant pool.</p>
          <div class="form-group" style="margin-top: 1rem;">
            <label>Amount (MVT)</label>
            <input type="number" id="detail-donate-mvt-amount" placeholder="100.0" class="input-field" />
          </div>
          <button class="btn btn-primary" onclick="donateMVTDirect('${sphereAddress}')">Donate MVT</button>
        </div>

        <!-- Create Proposal inside Sphere -->
        <div class="card-form">
          <h3>Create Sphere Proposal</h3>
          <p class="subtitle">Propose an initiative or grant disbursement.</p>
          <div class="form-group">
            <input type="text" id="detail-prop-title" placeholder="Proposal Title" class="input-field" />
          </div>
          <div class="form-group">
            <textarea id="detail-prop-desc" placeholder="Proposal details & milestone plan..." class="textarea-field" rows="2"></textarea>
          </div>
          <div class="form-group">
            <input type="text" id="detail-prop-target" placeholder="Target / Recipient Address (0x...)" class="input-field font-mono" />
          </div>
          <div class="form-group">
            <input type="number" id="detail-prop-mvt" placeholder="MVT Grant Amount (Optional)" class="input-field" />
          </div>
          <button class="btn btn-primary" onclick="submitSphereProposal('${sphereAddress}')">Submit Proposal</button>
        </div>
      </div>

      <!-- Sphere Proposals Section -->
      <div class="proposals-section">
        <h3>Sphere Governance Proposals</h3>
        <div class="proposals-list" style="margin-top: 1rem;">
          ${proposalsHtml}
        </div>
      </div>
    `;
  } catch (error) {
    console.error("Error viewing sphere:", error);
    showToast(`Failed to load Sphere: ${error.message}`, "error");
  }
};

window.joinSphereDirect = async function (sphereAddress) {
  if (!signer) {
    showToast("Please connect your wallet first.", "error");
    return;
  }
  try {
    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    showToast("Submitting transaction to join sphere...", "info");
    const tx = await sphere.joinSphere();
    await tx.wait();
    showToast("Successfully joined Sphere!", "success");
    loadSpheres();
    if (currentSelectedSphere === sphereAddress) viewSphereDetail(sphereAddress);
  } catch (err) {
    console.error(err);
    showToast(`Failed to join: ${err.reason || err.message}`, "error");
  }
};

window.leaveSphereDirect = async function (sphereAddress) {
  if (!signer) return;
  try {
    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    const tx = await sphere.leaveSphere();
    await tx.wait();
    showToast("Left sphere.", "info");
    viewSphereDetail(sphereAddress);
  } catch (err) {
    showToast(`Error: ${err.reason || err.message}`, "error");
  }
};

window.donateMVTDirect = async function (sphereAddress) {
  if (!signer) {
    showToast("Please connect wallet.", "error");
    return;
  }
  const amountStr = document.getElementById("detail-donate-mvt-amount").value;
  if (!amountStr || Number(amountStr) <= 0) {
    showToast("Enter a valid donation amount.", "error");
    return;
  }

  try {
    const amountWei = ethers.parseEther(amountStr);
    const allowance = await tokenContract.allowance(userAddress, sphereAddress);
    if (allowance < amountWei) {
      showToast("Approving MVT transfer...", "info");
      const approveTx = await tokenContract.approve(sphereAddress, amountWei);
      await approveTx.wait();
    }

    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    showToast("Executing donation...", "info");
    const tx = await sphere.donateMVT(amountWei);
    await tx.wait();
    showToast(`Donated ${amountStr} MVT successfully!`, "success");
    viewSphereDetail(sphereAddress);
    updateMVTBalance();
  } catch (err) {
    showToast(`Donation failed: ${err.reason || err.message}`, "error");
  }
};

window.submitSphereProposal = async function (sphereAddress) {
  if (!signer) return showToast("Connect wallet first", "error");
  const title = document.getElementById("detail-prop-title").value;
  const desc = document.getElementById("detail-prop-desc").value;
  const target = document.getElementById("detail-prop-target").value || ethers.ZeroAddress;
  const mvt = document.getElementById("detail-prop-mvt").value || "0";

  if (!title) return showToast("Title required", "error");

  try {
    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    const mvtWei = ethers.parseEther(mvt);
    const tx = await sphere.createProposal(title, desc, target, 0, "0x", mvtWei, 86400); // 1 day
    await tx.wait();
    showToast("Proposal created successfully!", "success");
    viewSphereDetail(sphereAddress);
  } catch (err) {
    showToast(`Error creating proposal: ${err.reason || err.message}`, "error");
  }
};

window.voteOnProposal = async function (sphereAddress, proposalId, support) {
  if (!signer) return showToast("Connect wallet", "error");
  try {
    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    const tx = await sphere.castVote(proposalId, support);
    await tx.wait();
    showToast("Vote cast successfully!", "success");
    viewSphereDetail(sphereAddress);
  } catch (err) {
    showToast(`Vote failed: ${err.reason || err.message}`, "error");
  }
};

window.executeProposalDirect = async function (sphereAddress, proposalId) {
  if (!signer) return showToast("Connect wallet", "error");
  try {
    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    const tx = await sphere.executeProposal(proposalId);
    await tx.wait();
    showToast("Proposal executed successfully!", "success");
    viewSphereDetail(sphereAddress);
  } catch (err) {
    showToast(`Execution failed: ${err.reason || err.message}`, "error");
  }
};

function renderProposalCard(sphereAddress, p, isMember) {
  const states = ["Active", "Passed", "Rejected", "Executed", "Canceled"];
  const stateStr = states[Number(p.state)];
  const forVotes = Number(p.forVotes);
  const againstVotes = Number(p.againstVotes);
  const total = forVotes + againstVotes;
  const forPct = total > 0 ? (forVotes / total) * 100 : 0;

  return `
    <div class="proposal-card">
      <div class="proposal-card-header">
        <h4>#${p.id} - ${escapeHtml(p.title)}</h4>
        <span class="proposal-status ${stateStr.toLowerCase()}">${stateStr}</span>
      </div>
      <p class="subtitle">${escapeHtml(p.desc)}</p>
      ${Number(p.mvtAmount) > 0 ? `<p style="font-size: 0.85rem; color: #a5b4fc;">Grant Target: ${p.target} (${ethers.formatEther(p.mvtAmount)} MVT)</p>` : ''}
      <div class="proposal-votes-bar">
        <div class="votes-for-bar" style="width: ${forPct}%;"></div>
        <div class="votes-against-bar" style="width: ${100 - forPct}%;"></div>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: var(--text-muted);">
        <span>For: ${forVotes}</span>
        <span>Against: ${againstVotes}</span>
      </div>
      <div class="proposal-card-actions">
        ${
          stateStr === "Active" && isMember
            ? `
            <button class="btn btn-success" onclick="voteOnProposal('${sphereAddress}', ${p.id}, true)">Vote For</button>
            <button class="btn btn-danger" onclick="voteOnProposal('${sphereAddress}', ${p.id}, false)">Vote Against</button>
          `
            : ""
        }
        ${
          stateStr === "Passed"
            ? `<button class="btn btn-primary" onclick="executeProposalDirect('${sphereAddress}', ${p.id})">Execute</button>`
            : ""
        }
      </div>
    </div>
  `;
}

async function handleCreateSphere(e) {
  e.preventDefault();
  if (!signer) return showToast("Connect wallet first", "error");

  const name = document.getElementById("sphere-name").value;
  const category = document.getElementById("sphere-category").value;
  const tags = document.getElementById("sphere-tags").value;
  const desc = document.getElementById("sphere-desc").value;

  try {
    showToast("Deploying Sphere contract via Master registry...", "info");
    const master = new ethers.Contract(CONFIG.MASTER_ADDRESS, MASTER_ABI, signer);
    const tx = await master.createSphere(name, desc, category, tags);
    await tx.wait();
    showToast("Sphere launched and registered successfully!", "success");

    document.getElementById("create-sphere-form").reset();
    document.querySelector('[data-tab="browse-tab"]').click();
  } catch (err) {
    showToast(`Creation failed: ${err.reason || err.message}`, "error");
  }
}

async function handleDirectTip(e) {
  e.preventDefault();
  if (!signer) return showToast("Connect wallet first", "error");

  const sphereAddress = document.getElementById("tip-sphere-select").value;
  const recipient = document.getElementById("tip-recipient").value;
  const amountStr = document.getElementById("tip-amount").value;
  const reason = document.getElementById("tip-reason").value;

  try {
    const amountWei = ethers.parseEther(amountStr);
    const allowance = await tokenContract.allowance(userAddress, sphereAddress);
    if (allowance < amountWei) {
      showToast("Approving MVT allowance for tip...", "info");
      const appTx = await tokenContract.approve(sphereAddress, amountWei);
      await appTx.wait();
    }

    const sphere = new ethers.Contract(sphereAddress, SPHERE_ABI, signer);
    showToast("Sending direct MVT tip...", "info");
    const tx = await sphere.tipMemberDirect(recipient, amountWei, reason);
    await tx.wait();
    showToast(`Tipped ${amountStr} MVT to ${recipient.slice(0, 6)}...!`, "success");
    document.getElementById("direct-tip-form").reset();
    updateMVTBalance();
  } catch (err) {
    showToast(`Tip failed: ${err.reason || err.message}`, "error");
  }
}

async function populateTippingSphereSelect() {
  const select = document.getElementById("tip-sphere-select");
  if (allSpheresCache.length === 0) await loadSpheres();
  select.innerHTML = '<option value="">Select a Sphere...</option>' +
    allSpheresCache.map((s) => `<option value="${s.address}">${escapeHtml(s.name)} (${s.category})</option>`).join("");
}

async function loadMasterGovernance() {
  const container = document.getElementById("master-proposals-container");
  if (!masterContract) return;

  try {
    const count = Number(await masterContract.getMasterProposalCount());
    if (count === 0) {
      container.innerHTML = '<p class="subtitle">No Master DAO-wide proposals yet.</p>';
      return;
    }

    let html = "";
    for (let i = 1; i <= count; i++) {
      const p = await masterContract.getMasterProposal(i);
      const states = ["Active", "Passed", "Rejected", "Executed", "Canceled"];
      const stateStr = states[Number(p.state)];
      const forMVT = ethers.formatEther(p.forVotes);
      const againstMVT = ethers.formatEther(p.againstVotes);

      html += `
        <div class="proposal-card">
          <div class="proposal-card-header">
            <h4>DAO Proposal #${p.id} - ${escapeHtml(p.title)}</h4>
            <span class="proposal-status ${stateStr.toLowerCase()}">${stateStr}</span>
          </div>
          <p class="subtitle">${escapeHtml(p.desc)}</p>
          <div style="margin-top: 0.75rem; font-size: 0.85rem; color: var(--text-muted);">
            <span>For: ${parseFloat(forMVT).toFixed(2)} MVT</span> | <span>Against: ${parseFloat(againstMVT).toFixed(2)} MVT</span>
          </div>
        </div>
      `;
    }
    container.innerHTML = html;
  } catch (err) {
    container.innerHTML = `<p>Error loading master proposals: ${err.message}</p>`;
  }
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}
