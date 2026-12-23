# Wind of Soltia: Shido Chronicles

Game **2D Action-RPG** berbasis **HTML5 Canvas, CSS, dan JavaScript murni** yang terinspirasi dari *Heroes Lore: Wind of Soltia*, dengan arsitektur **Hybrid Web3 di Shido Network**:

1. **Gameplay Real-Time Off-Chain (60 FPS):**
   - Gerak 8 arah (`WASD` / Panah / Touch D-Pad), kombo tebasan 3 tahap (`Spasi` / `J`), Dash kebal sesaat (`Shift` / `K`), dan 4 **Guardian Spirit** (**Sylph** Angin, **Ignis** Api, **Volt** Petir, **Terra** Tanah) dengan skill aktif + pasif (`1`–`4`).
   - 4 Zona saling terhubung: **Desa Rania** (aman + NPC), **Hutan Angin**, **Reruntuhan Kuil Soltia**, dan **Altar Puncak Angin** (Boss **Zephyros, Rogue Guardian**).
   - Perubahan visual karakter secara langsung saat mengganti senjata/zirah dan Guardian.
   - Misi cerita, peti harta karun, *Item Mixing/Synthesis*, dan *Refining* senjata (+1 s/d +7 dengan risiko pecah tanpa *Segel Penjaga*).

2. **Integrasi On-Chain Shido Network & Mode Simulasi Lokal:**
   - Kontrak `contracts/SoltiaChronicles.sol` (ERC-721 + Material Ledger + Refining + Synthesis + EIP-712 Boss Loot Claim + Marketplace Escrow) tanpa ketergantungan import eksternal.
   - Mendukung **Mode Simulasi Lokal** (langsung bisa mencoba klaim Starter NFT, Refining NFT, Synthesis NFT, Boss Loot Claim, serta Marketplace SHIDO tanpa gas) dan **Mode On-Chain** ke **Shido Testnet (`9007`)** / **Shido Mainnet (`9008`)**.

## Cara Menjalankan

Klik dua kali **`jalankan-server.bat`** (menggunakan PowerShell bawaan Windows, tanpa perlu Node.js), lalu browser akan membuka:
`http://localhost:8788/index.html`

## Cara Deploy Smart Contract ke Shido Testnet (`9007`)

1. Tambahkan **Shido Testnet** di MetaMask:
   - RPC URL: `https://rpc-testnet-nodes.shidoscan.com`
   - Chain ID: `9007`
   - Currency Symbol: `SHIDO`
   - Block Explorer: `https://testnet.shidoscan.com`
2. Buka [Remix IDE](https://remix.ethereum.org), salin isi `contracts/SoltiaChronicles.sol`, lalu compile dengan Solidity `0.8.20`+.
3. Pada **Deploy**, masukkan alamat wallet Anda sendiri sebagai `initialSigner` (atau `0x0000000000000000000000000000000000000000` agar otomatis memakai deployer), lalu deploy menggunakan **Injected Provider - MetaMask**.
4. Salin alamat kontrak hasil deploy ke tab **⛓️ Shido & Market → Alamat Kontrak** di dalam game.
