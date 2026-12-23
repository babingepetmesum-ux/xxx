(function () {
  const SHIDO_NETWORKS = {
    testnet: {
      key: "testnet",
      chainId: 9007,
      chainIdHex: "0x232f",
      name: "Shido Testnet",
      rpcUrls: ["https://rpc-testnet-nodes.shidoscan.com"],
      symbol: "SHIDO",
      decimals: 18,
      explorer: "https://testnet.shidoscan.com"
    },
    mainnet: {
      key: "mainnet",
      chainId: 9008,
      chainIdHex: "0x2330",
      name: "Shido Network",
      rpcUrls: ["https://evm.shidoscan.net"],
      symbol: "SHIDO",
      decimals: 18,
      explorer: "https://shidoscan.com"
    }
  };

  const CONTRACT_ABI = [
    "function forgeFee() view returns (uint256)",
    "function trustedSigner() view returns (address)",
    "function hasClaimedStarter(address) view returns (bool)",
    "function getPlayerMaterials(address player) view returns (uint256[4])",
    "function getPlayerGearIds(address player) view returns (uint256[])",
    "function gearStats(uint256) view returns (uint8 itemType, uint8 rarity, uint8 element, uint8 refineLevel, uint16 baseAtk, uint16 baseDef, uint64 mintedAt, string itemName)",
    "function getActiveListings() view returns (tuple(uint256 tokenId, address seller, uint256 price, bool active)[])",
    "function claimStarterKit() returns (uint256)",
    "function synthesizeGear(uint8 targetType, uint8 element, string desiredName) payable returns (uint256)",
    "function refineGear(uint256 tokenId, bool useGuardianSeal) returns (bool success, bool shattered)",
    "function claimLootWithSig(uint256 nonce, uint8 itemType, uint8 rarity, uint8 element, uint16 baseAtk, uint16 baseDef, string itemName, uint256 matWind, uint256 matStone, uint256 matSeal, uint256 matEssence, uint256 rewardShido, bytes signature) returns (uint256)",
    "function listGear(uint256 tokenId, uint256 priceWei)",
    "function cancelListing(uint256 tokenId)",
    "function buyGear(uint256 tokenId) payable",
    "event GearRefined(address indexed player, uint256 indexed tokenId, bool success, bool shattered, uint8 newLevel)",
    "event GearMinted(address indexed player, uint256 indexed tokenId, string itemName, uint8 itemType, uint8 rarity, uint8 element)"
  ];

  const STORAGE_SIM_KEY = "shido_soltia_sim_v1";
  const STORAGE_CONTRACT_KEY = "shido_soltia_contract_v1";

  function refineChance(level) {
    if (level === 0) return 95;
    if (level === 1) return 85;
    if (level === 2) return 75;
    if (level === 3) return 60;
    if (level === 4) return 45;
    if (level === 5) return 30;
    return 20;
  }

  class ShidoSoltiaWeb3 {
    constructor() {
      this.networkKey = "testnet";
      this.execMode = "sim"; // 'sim' | 'onchain'
      this.contractAddress = localStorage.getItem(STORAGE_CONTRACT_KEY) || "";
      this.provider = null;
      this.signer = null;
      this.account = null;
      this.currentChainId = null;
      this.onStateChanged = null;

      this._initSimStore();
    }

    _initSimStore() {
      const raw = localStorage.getItem(STORAGE_SIM_KEY);
      if (raw) {
        try {
          this.sim = JSON.parse(raw);
          return;
        } catch (_) {}
      }
      this.sim = {
        wallet: "0xRonin...7a9B (Simulasi)",
        shidoBalance: 10.0,
        nextTokenId: 104,
        hasStarter: false,
        materials: { matWind: 2, matStone: 2, matSeal: 1, matEssence: 2 },
        nfts: [],
        listings: [
          {
            tokenId: 101,
            seller: "0xAramor...31E2",
            priceShido: 0.45,
            gear: {
              id: "nft-101",
              tokenId: 101,
              isNft: true,
              itemName: "Pedang Api Ignis",
              itemType: 0,
              rarity: 2,
              element: 2,
              refineLevel: 3,
              baseAtk: 39,
              baseDef: 10
            }
          },
          {
            tokenId: 102,
            seller: "0xReah...90A4",
            priceShido: 0.35,
            gear: {
              id: "nft-102",
              tokenId: 102,
              isNft: true,
              itemName: "Jubah Guardian Sylph",
              itemType: 1,
              rarity: 2,
              element: 1,
              refineLevel: 2,
              baseAtk: 8,
              baseDef: 32
            }
          },
          {
            tokenId: 103,
            seller: "0xKael...4C88",
            priceShido: 0.85,
            gear: {
              id: "nft-103",
              tokenId: 103,
              isNft: true,
              itemName: "Relik Petir Soltia",
              itemType: 3,
              rarity: 3,
              element: 3,
              refineLevel: 4,
              baseAtk: 42,
              baseDef: 34
            }
          }
        ]
      };
      this._saveSim();
    }

    _saveSim() {
      localStorage.setItem(STORAGE_SIM_KEY, JSON.stringify(this.sim));
    }

    getNetwork() {
      return SHIDO_NETWORKS[this.networkKey] || SHIDO_NETWORKS.testnet;
    }

    setNetwork(key) {
      if (SHIDO_NETWORKS[key]) this.networkKey = key;
    }

    setExecMode(mode) {
      this.execMode = mode === "onchain" ? "onchain" : "sim";
    }

    setContractAddress(addr) {
      this.contractAddress = (addr || "").trim();
      localStorage.setItem(STORAGE_CONTRACT_KEY, this.contractAddress);
    }

    shortAddress(addr) {
      if (!addr) return "-";
      if (addr.length <= 16) return addr;
      return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
    }

    isRightChain() {
      return Number(this.currentChainId) === this.getNetwork().chainId;
    }

    async connectWallet() {
      const ethers = window.SoltiaLibs && window.SoltiaLibs.ethers;
      if (!ethers) throw new Error("Library ethers.js belum siap (cek koneksi internet/CDN).");
      if (!window.ethereum) {
        throw new Error(
          "MetaMask / Shido Wallet tidak terdeteksi. Jalankan lewat jalankan-server.bat (http://localhost:8788)."
        );
      }

      this.provider = new ethers.BrowserProvider(window.ethereum);
      await this.provider.send("eth_requestAccounts", []);
      this.signer = await this.provider.getSigner();
      this.account = await this.signer.getAddress();
      const net = await this.provider.getNetwork();
      this.currentChainId = Number(net.chainId);

      if (!this._bound) {
        this._bound = true;
        window.ethereum.on("accountsChanged", (accs) => {
          this.account = accs[0] || null;
          this.onStateChanged && this.onStateChanged();
        });
        window.ethereum.on("chainChanged", (hexId) => {
          this.currentChainId = parseInt(hexId, 16);
          this.onStateChanged && this.onStateChanged();
        });
      }

      this.onStateChanged && this.onStateChanged();
      return this.account;
    }

    async switchToShido() {
      if (!window.ethereum) throw new Error("MetaMask tidak terdeteksi.");
      const target = this.getNetwork();
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: target.chainIdHex }]
        });
      } catch (err) {
        if (err && (err.code === 4902 || String(err.message || "").includes("Unrecognized chain"))) {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: target.chainIdHex,
                chainName: target.name,
                nativeCurrency: {
                  name: target.symbol,
                  symbol: target.symbol,
                  decimals: target.decimals
                },
                rpcUrls: target.rpcUrls,
                blockExplorerUrls: [target.explorer]
              }
            ]
          });
        } else {
          throw err;
        }
      }
      if (this.provider) {
        const net = await this.provider.getNetwork();
        this.currentChainId = Number(net.chainId);
      } else {
        this.currentChainId = target.chainId;
      }
      this.onStateChanged && this.onStateChanged();
    }

    _getContract(withSigner = true) {
      const ethers = window.SoltiaLibs && window.SoltiaLibs.ethers;
      if (!ethers) throw new Error("ethers.js belum siap.");
      if (!this.contractAddress || !ethers.isAddress(this.contractAddress)) {
        throw new Error("Alamat kontrak SoltiaChronicles belum diisi atau tidak valid.");
      }
      if (!this.signer && withSigner) {
        throw new Error("Hubungkan Wallet MetaMask terlebih dahulu.");
      }
      if (!this.isRightChain()) {
        throw new Error(`Wallet harus berada di ${this.getNetwork().name} (Chain ID ${this.getNetwork().chainId}).`);
      }
      return new ethers.Contract(this.contractAddress, CONTRACT_ABI, withSigner ? this.signer : this.provider);
    }

    // -----------------------------------------------------------------------
    // Read State (Sim or On-Chain)
    // -----------------------------------------------------------------------
    async fetchAccountData() {
      if (this.execMode === "sim") {
        return {
          mode: "sim",
          address: this.sim.wallet,
          shidoBalance: this.sim.shidoBalance,
          hasStarter: this.sim.hasStarter,
          materials: { ...this.sim.materials },
          nfts: this.sim.nfts.map((g) => ({ ...g })),
          listings: this.sim.listings.map((l) => ({ ...l, gear: { ...l.gear } }))
        };
      }

      if (!this.account || !this.provider || !this.contractAddress) {
        return {
          mode: "onchain",
          address: this.account,
          shidoBalance: 0,
          hasStarter: false,
          materials: { matWind: 0, matStone: 0, matSeal: 0, matEssence: 0 },
          nfts: [],
          listings: []
        };
      }

      const ethers = window.SoltiaLibs.ethers;
      const contract = this._getContract(false);
      const [balWei, claimed, mats, ids, rawListings] = await Promise.all([
        this.provider.getBalance(this.account),
        contract.hasClaimedStarter(this.account),
        contract.getPlayerMaterials(this.account),
        contract.getPlayerGearIds(this.account),
        contract.getActiveListings()
      ]);

      const nfts = [];
      for (const tidBig of ids) {
        const tid = Number(tidBig);
        const st = await contract.gearStats(tid);
        nfts.push(this._tupleToGear(tid, st));
      }

      const listings = [];
      for (const l of rawListings) {
        if (!l.active) continue;
        const tid = Number(l.tokenId);
        const st = await contract.gearStats(tid);
        listings.push({
          tokenId: tid,
          seller: l.seller,
          priceShido: Number(ethers.formatEther(l.price)),
          gear: this._tupleToGear(tid, st)
        });
      }

      return {
        mode: "onchain",
        address: this.account,
        shidoBalance: Number(ethers.formatEther(balWei)),
        hasStarter: claimed,
        materials: {
          matWind: Number(mats[0]),
          matStone: Number(mats[1]),
          matSeal: Number(mats[2]),
          matEssence: Number(mats[3])
        },
        nfts,
        listings
      };
    }

    _tupleToGear(tokenId, st) {
      return {
        id: `nft-${tokenId}`,
        tokenId,
        isNft: true,
        itemType: Number(st.itemType ?? st[0]),
        rarity: Number(st.rarity ?? st[1]),
        element: Number(st.element ?? st[2]),
        refineLevel: Number(st.refineLevel ?? st[3]),
        baseAtk: Number(st.baseAtk ?? st[4]),
        baseDef: Number(st.baseDef ?? st[5]),
        itemName: st.itemName ?? st[7]
      };
    }

    // -----------------------------------------------------------------------
    // Actions: Starter Kit, Synthesis, Refining, Boss Loot Claim, Market
    // -----------------------------------------------------------------------
    async claimStarterKit() {
      if (this.execMode === "sim") {
        if (this.sim.hasStarter) throw new Error("Starter Kit NFT sudah pernah diklaim.");
        this.sim.hasStarter = true;
        const tid = this.sim.nextTokenId++;
        const gear = {
          id: `nft-${tid}`,
          tokenId: tid,
          isNft: true,
          itemType: 0,
          rarity: 1,
          element: 1,
          refineLevel: 0,
          baseAtk: 15,
          baseDef: 3,
          itemName: "Pedang Angin Rania"
        };
        this.sim.nfts.push(gear);
        this.sim.materials.matWind += 3;
        this.sim.materials.matStone += 3;
        this.sim.materials.matSeal += 1;
        this.sim.materials.matEssence += 2;
        this._saveSim();
        return { gear, txHash: "0xSIM_STARTER_" + tid };
      }

      const contract = this._getContract(true);
      const tx = await contract.claimStarterKit();
      await tx.wait();
      return { txHash: tx.hash };
    }

    async synthesizeNftGear(targetType, element, desiredName) {
      if (this.execMode === "sim") {
        if (this.sim.materials.matWind < 2 || this.sim.materials.matEssence < 2) {
          throw new Error("Butuh minimal 2 Kristal Angin & 2 Esensi Soltia di saldo Shido Simulasi.");
        }
        if (this.sim.shidoBalance < 0.001) throw new Error("Saldo SHIDO simulasi tidak cukup.");
        this.sim.materials.matWind -= 2;
        this.sim.materials.matEssence -= 2;
        this.sim.shidoBalance = Number((this.sim.shidoBalance - 0.001).toFixed(4));

        const roll = Math.floor(Math.random() * 100);
        const rarity = roll >= 92 ? 3 : roll >= 70 ? 2 : roll >= 30 ? 1 : 0;
        const bonus = Math.floor(Math.random() * 8);
        let atk = 0;
        let def = 0;
        if (targetType === 0) {
          atk = 12 + rarity * 10 + bonus;
          def = 2 + rarity * 2;
        } else if (targetType === 1) {
          atk = 2 + rarity * 2;
          def = 10 + rarity * 8 + bonus;
        } else if (targetType === 2) {
          atk = 6 + rarity * 5 + Math.floor(bonus / 2);
          def = 6 + rarity * 5 + Math.floor(bonus / 2);
        } else {
          atk = 10 + rarity * 7 + Math.floor(bonus / 2);
          def = 8 + rarity * 6 + Math.floor(bonus / 2);
        }

        const tid = this.sim.nextTokenId++;
        const gear = {
          id: `nft-${tid}`,
          tokenId: tid,
          isNft: true,
          itemType: Number(targetType),
          rarity,
          element: Number(element),
          refineLevel: 0,
          baseAtk: atk,
          baseDef: def,
          itemName: desiredName
        };
        this.sim.nfts.push(gear);
        this._saveSim();
        return { gear, txHash: "0xSIM_SYNTH_" + tid };
      }

      const contract = this._getContract(true);
      const fee = await contract.forgeFee();
      const tx = await contract.synthesizeGear(targetType, element, desiredName, { value: fee });
      await tx.wait();
      return { txHash: tx.hash };
    }

    async refineNftGear(tokenId, useSeal) {
      if (this.execMode === "sim") {
        const idx = this.sim.nfts.findIndex((g) => g.tokenId === tokenId);
        if (idx === -1) throw new Error("NFT Gear tidak ditemukan di wallet simulasi.");
        if (this.sim.materials.matStone < 1) throw new Error("Butuh 1 Batu Tempa di saldo Shido Simulasi.");
        if (useSeal && this.sim.materials.matSeal < 1) throw new Error("Butuh 1 Segel Penjaga di saldo Shido Simulasi.");

        const g = this.sim.nfts[idx];
        if (g.refineLevel >= 7) throw new Error("Sudah mencapai batas maksimal +7.");

        this.sim.materials.matStone -= 1;
        if (useSeal) this.sim.materials.matSeal -= 1;

        const chance = refineChance(g.refineLevel);
        const roll = Math.random() * 100;
        let success = false;
        let shattered = false;

        if (roll < chance) {
          success = true;
          g.refineLevel += 1;
          g.baseAtk += g.itemType === 1 ? 2 : 5;
          g.baseDef += g.itemType === 0 ? 2 : 4;
        } else if (!useSeal && g.refineLevel >= 2) {
          shattered = true;
          this.sim.nfts.splice(idx, 1);
        }

        this._saveSim();
        return { success, shattered, gear: shattered ? null : g, txHash: "0xSIM_REFINE_" + tokenId };
      }

      const contract = this._getContract(true);
      const tx = await contract.refineGear(tokenId, useSeal);
      const receipt = await tx.wait();

      let success = false;
      let shattered = false;
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === "GearRefined") {
            success = parsed.args.success;
            shattered = parsed.args.shattered;
          }
        } catch (_) {}
      }
      return { success, shattered, txHash: tx.hash };
    }

    async claimBossVoucher(voucher) {
      if (this.execMode === "sim") {
        const tid = this.sim.nextTokenId++;
        const gear = {
          id: `nft-${tid}`,
          tokenId: tid,
          isNft: true,
          itemType: voucher.itemType,
          rarity: voucher.rarity,
          element: voucher.element,
          refineLevel: 0,
          baseAtk: voucher.baseAtk,
          baseDef: voucher.baseDef,
          itemName: voucher.itemName
        };
        this.sim.nfts.push(gear);
        this.sim.materials.matWind += voucher.matWind;
        this.sim.materials.matStone += voucher.matStone;
        this.sim.materials.matSeal += voucher.matSeal;
        this.sim.materials.matEssence += voucher.matEssence;
        this.sim.shidoBalance = Number((this.sim.shidoBalance + voucher.rewardShido).toFixed(4));
        this._saveSim();
        return { gear, txHash: "0xSIM_BOSS_CLAIM_" + tid };
      }

      const ethers = window.SoltiaLibs.ethers;
      const contract = this._getContract(true);
      const signerAddr = await contract.trustedSigner();
      let signature = voucher.signature;

      // If current wallet IS trustedSigner (e.g. developer testing their own contract deployment), sign live via EIP-712!
      if (!signature) {
        if (signerAddr.toLowerCase() !== this.account.toLowerCase()) {
          throw new Error(
            `Voucher belum ditandatangani oleh trustedSigner (${this.shortAddress(signerAddr)}). Gunakan wallet deployer yang menjadi trustedSigner atau Mode Simulasi.`
          );
        }
        const domain = {
          name: "SoltiaChronicles",
          version: "1",
          chainId: this.getNetwork().chainId,
          verifyingContract: this.contractAddress
        };
        const types = {
          LootClaim: [
            { name: "player", type: "address" },
            { name: "nonce", type: "uint256" },
            { name: "itemType", type: "uint8" },
            { name: "rarity", type: "uint8" },
            { name: "element", type: "uint8" },
            { name: "baseAtk", type: "uint16" },
            { name: "baseDef", type: "uint16" },
            { name: "itemName", type: "string" },
            { name: "matWind", type: "uint256" },
            { name: "matStone", type: "uint256" },
            { name: "matSeal", type: "uint256" },
            { name: "matEssence", type: "uint256" },
            { name: "rewardShido", type: "uint256" }
          ]
        };
        const rewardWei = ethers.parseEther(String(voucher.rewardShido || 0));
        const value = {
          player: this.account,
          nonce: voucher.nonce,
          itemType: voucher.itemType,
          rarity: voucher.rarity,
          element: voucher.element,
          baseAtk: voucher.baseAtk,
          baseDef: voucher.baseDef,
          itemName: voucher.itemName,
          matWind: voucher.matWind,
          matStone: voucher.matStone,
          matSeal: voucher.matSeal,
          matEssence: voucher.matEssence,
          rewardShido: rewardWei
        };
        signature = await this.signer.signTypedData(domain, types, value);
      }

      const rewardWei = ethers.parseEther(String(voucher.rewardShido || 0));
      const tx = await contract.claimLootWithSig(
        voucher.nonce,
        voucher.itemType,
        voucher.rarity,
        voucher.element,
        voucher.baseAtk,
        voucher.baseDef,
        voucher.itemName,
        voucher.matWind,
        voucher.matStone,
        voucher.matSeal,
        voucher.matEssence,
        rewardWei,
        signature
      );
      await tx.wait();
      return { txHash: tx.hash };
    }

    async listGearForSale(tokenId, priceShido) {
      if (this.execMode === "sim") {
        const idx = this.sim.nfts.findIndex((g) => g.tokenId === tokenId);
        if (idx === -1) throw new Error("NFT tidak ditemukan.");
        const [gear] = this.sim.nfts.splice(idx, 1);
        this.sim.listings.push({
          tokenId,
          seller: this.sim.wallet,
          priceShido: Number(priceShido),
          gear
        });
        this._saveSim();
        return { txHash: "0xSIM_LIST_" + tokenId };
      }

      const ethers = window.SoltiaLibs.ethers;
      const contract = this._getContract(true);
      const tx = await contract.listGear(tokenId, ethers.parseEther(String(priceShido)));
      await tx.wait();
      return { txHash: tx.hash };
    }

    async cancelGearListing(tokenId) {
      if (this.execMode === "sim") {
        const idx = this.sim.listings.findIndex((l) => l.tokenId === tokenId);
        if (idx === -1) throw new Error("Listing tidak ditemukan.");
        const [l] = this.sim.listings.splice(idx, 1);
        this.sim.nfts.push(l.gear);
        this._saveSim();
        return { txHash: "0xSIM_CANCEL_" + tokenId };
      }

      const contract = this._getContract(true);
      const tx = await contract.cancelListing(tokenId);
      await tx.wait();
      return { txHash: tx.hash };
    }

    async buyGearListing(tokenId, priceShido) {
      if (this.execMode === "sim") {
        const idx = this.sim.listings.findIndex((l) => l.tokenId === tokenId);
        if (idx === -1) throw new Error("Listing tidak ditemukan.");
        const l = this.sim.listings[idx];
        if (l.seller === this.sim.wallet) throw new Error("Tidak bisa membeli item sendiri.");
        if (this.sim.shidoBalance < l.priceShido) throw new Error("Saldo SHIDO simulasi tidak mencukupi.");

        this.sim.shidoBalance = Number((this.sim.shidoBalance - l.priceShido).toFixed(4));
        this.sim.listings.splice(idx, 1);
        this.sim.nfts.push(l.gear);
        this._saveSim();
        return { gear: l.gear, txHash: "0xSIM_BUY_" + tokenId };
      }

      const ethers = window.SoltiaLibs.ethers;
      const contract = this._getContract(true);
      const tx = await contract.buyGear(tokenId, { value: ethers.parseEther(String(priceShido)) });
      await tx.wait();
      return { txHash: tx.hash };
    }
  }

  window.ShidoSoltiaWeb3 = new ShidoSoltiaWeb3();
  window.SoltiaRefineChance = refineChance;
})();
