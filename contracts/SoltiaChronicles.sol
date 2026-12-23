// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SoltiaChronicles
 * @notice Self-contained ERC-721 + Game Material + Refining + Synthesis + Marketplace
 *         contract for "Wind of Soltia: Shido Chronicles" on Shido Network (Testnet 9007 / Mainnet 9008).
 *         Zero external imports so it compiles directly in Remix IDE without npm.
 */
contract SoltiaChronicles {
    // -------------------------------------------------------------------------
    // Reentrancy Guard & Ownership
    // -------------------------------------------------------------------------
    uint256 private _locked = 1;
    address public owner;
    address public trustedSigner; // Off-chain authoritative game server / arbiter for EIP-712 boss loot claims

    modifier nonReentrant() {
        require(_locked == 1, "ReentrancyGuard: reentrant call");
        _locked = 2;
        _;
        _locked = 1;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    // -------------------------------------------------------------------------
    // ERC-721 Core State
    // -------------------------------------------------------------------------
    string public constant name = "Soltia Chronicles Gear";
    string public constant symbol = "SOLTIA";

    uint256 public nextTokenId = 1;
    uint256 public forgeFee = 0.001 ether; // 0.001 SHIDO default forge fee
    uint256 public marketFeeBps = 250; // 2.5% goes to Boss Bounty Pool

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    // -------------------------------------------------------------------------
    // RPG Data Structures
    // -------------------------------------------------------------------------
    // itemType: 0 = Sword, 1 = Armor, 2 = Relic/Accessory, 3 = Guardian Spirit
    // rarity:   0 = Common, 1 = Rare, 2 = Epic, 3 = Mythic
    // element:  0 = Neutral, 1 = Wind, 2 = Fire, 3 = Thunder, 4 = Earth
    struct GearStats {
        uint8 itemType;
        uint8 rarity;
        uint8 element;
        uint8 refineLevel;
        uint16 baseAtk;
        uint16 baseDef;
        uint64 mintedAt;
        string itemName;
    }

    struct Listing {
        uint256 tokenId;
        address seller;
        uint256 price;
        bool active;
    }

    mapping(uint256 => GearStats) public gearStats;
    mapping(address => uint256[]) private _ownedTokens;
    mapping(uint256 => uint256) private _ownedTokensIndex;

    // Material IDs: 1 = Wind Crystal, 2 = Refining Stone, 3 = Guardian Seal, 4 = Soltia Essence
    mapping(address => mapping(uint256 => uint256)) public materialBalances;
    mapping(address => bool) public hasClaimedStarter;
    mapping(address => mapping(uint256 => bool)) public usedLootNonces;
    mapping(address => uint256) private _rngNonces;

    // Marketplace Escrow
    mapping(uint256 => Listing) public listings;
    uint256[] private _activeListingIds;
    mapping(uint256 => uint256) private _activeListingIndex;

    // EIP-712 Domain
    bytes32 public immutable DOMAIN_SEPARATOR;
    bytes32 public constant LOOT_CLAIM_TYPEHASH = keccak256(
        "LootClaim(address player,uint256 nonce,uint8 itemType,uint8 rarity,uint8 element,uint16 baseAtk,uint16 baseDef,string itemName,uint256 matWind,uint256 matStone,uint256 matSeal,uint256 matEssence,uint256 rewardShido)"
    );

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    event StarterClaimed(address indexed player, uint256 indexed tokenId);
    event GearMinted(address indexed player, uint256 indexed tokenId, string itemName, uint8 itemType, uint8 rarity, uint8 element);
    event GearRefined(address indexed player, uint256 indexed tokenId, bool success, bool shattered, uint8 newLevel);
    event MaterialsUpdated(address indexed player, uint256 matWind, uint256 matStone, uint256 matSeal, uint256 matEssence);
    event LootClaimed(address indexed player, uint256 indexed nonce, uint256 tokenId, uint256 rewardShido);
    event ItemListed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);
    event ItemSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price);
    event BountyFunded(address indexed sender, uint256 amount);

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------
    constructor(address initialSigner) {
        owner = msg.sender;
        trustedSigner = initialSigner == address(0) ? msg.sender : initialSigner;

        uint256 chainId;
        assembly {
            chainId := chainid()
        }
        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("SoltiaChronicles")),
                keccak256(bytes("1")),
                chainId,
                address(this)
            )
        );
    }

    receive() external payable {
        emit BountyFunded(msg.sender, msg.value);
    }

    // -------------------------------------------------------------------------
    // Admin Controls
    // -------------------------------------------------------------------------
    function setTrustedSigner(address newSigner) external onlyOwner {
        require(newSigner != address(0), "Invalid signer");
        trustedSigner = newSigner;
    }

    function setForgeFee(uint256 newFee) external onlyOwner {
        forgeFee = newFee;
    }

    function setMarketFeeBps(uint256 newBps) external onlyOwner {
        require(newBps <= 1000, "Max 10%");
        marketFeeBps = newBps;
    }

    function fundBountyPool() external payable {
        require(msg.value > 0, "Zero SHIDO");
        emit BountyFunded(msg.sender, msg.value);
    }

    // -------------------------------------------------------------------------
    // Gameplay Entry: Starter Kit & Synthesis Crafting
    // -------------------------------------------------------------------------
    function claimStarterKit() external nonReentrant returns (uint256 tokenId) {
        require(!hasClaimedStarter[msg.sender], "Starter already claimed");
        hasClaimedStarter[msg.sender] = true;

        tokenId = _mintGear(
            msg.sender,
            0, // Sword
            1, // Rare
            1, // Wind
            14,
            2,
            "Pedang Angin Rania"
        );

        materialBalances[msg.sender][1] += 3; // Wind Crystal
        materialBalances[msg.sender][2] += 3; // Refining Stone
        materialBalances[msg.sender][3] += 1; // Guardian Seal
        materialBalances[msg.sender][4] += 2; // Soltia Essence

        emit StarterClaimed(msg.sender, tokenId);
        emit MaterialsUpdated(msg.sender, 3, 3, 1, 2);
    }

    /**
     * @notice Craft a new Gear NFT via Item Synthesis (Mixing).
     *         Requires 2 Wind Crystals + 2 Soltia Essences + forgeFee.
     */
    function synthesizeGear(
        uint8 targetType,
        uint8 element,
        string calldata desiredName
    ) external payable nonReentrant returns (uint256 tokenId) {
        require(targetType <= 3, "Invalid itemType");
        require(element <= 4, "Invalid element");
        require(msg.value >= forgeFee, "Insufficient forge fee");
        require(materialBalances[msg.sender][1] >= 2, "Need 2 Wind Crystal");
        require(materialBalances[msg.sender][4] >= 2, "Need 2 Soltia Essence");
        require(bytes(desiredName).length > 0 && bytes(desiredName).length <= 42, "Invalid name");

        materialBalances[msg.sender][1] -= 2;
        materialBalances[msg.sender][4] -= 2;

        uint256 rand = _pseudoRandom(msg.sender);
        uint256 roll = rand % 100;
        uint8 rarity = 0;
        if (roll >= 92) {
            rarity = 3; // Mythic (8%)
        } else if (roll >= 70) {
            rarity = 2; // Epic (22%)
        } else if (roll >= 30) {
            rarity = 1; // Rare (40%)
        }

        uint16 atk = 0;
        uint16 def = 0;
        uint16 bonus = uint16((rand >> 8) % 8);
        if (targetType == 0) {
            atk = uint16(12 + rarity * 10 + bonus);
            def = uint16(2 + rarity * 2);
        } else if (targetType == 1) {
            atk = uint16(2 + rarity * 2);
            def = uint16(10 + rarity * 8 + bonus);
        } else if (targetType == 2) {
            atk = uint16(6 + rarity * 5 + (bonus / 2));
            def = uint16(6 + rarity * 5 + (bonus / 2));
        } else {
            // Guardian Spirit Relic
            atk = uint16(10 + rarity * 7 + (bonus / 2));
            def = uint16(8 + rarity * 6 + (bonus / 2));
        }

        tokenId = _mintGear(msg.sender, targetType, rarity, element, atk, def, desiredName);
    }

    /**
     * @notice Iconic Wind of Soltia Refining System:
     *         Consumes 1 Refining Stone. Optional Guardian Seal protects gear from shattering on failure.
     *         Note: Uses block.prevrandao for low-latency testnet/demo UX; high-stakes mainnet drops should pair with VRF/commit-reveal.
     */
    function refineGear(uint256 tokenId, bool useGuardianSeal) external nonReentrant returns (bool success, bool shattered) {
        require(ownerOf(tokenId) == msg.sender, "Not gear owner");
        require(materialBalances[msg.sender][2] >= 1, "Need 1 Refining Stone");

        GearStats storage g = gearStats[tokenId];
        require(g.refineLevel < 7, "Max refine +7 reached");

        materialBalances[msg.sender][2] -= 1;
        if (useGuardianSeal) {
            require(materialBalances[msg.sender][3] >= 1, "Need 1 Guardian Seal");
            materialBalances[msg.sender][3] -= 1;
        }

        uint256 successChance = _refineChance(g.refineLevel);
        uint256 roll = _pseudoRandom(msg.sender) % 100;

        if (roll < successChance) {
            g.refineLevel += 1;
            g.baseAtk += (g.itemType == 1) ? 2 : 5;
            g.baseDef += (g.itemType == 0) ? 2 : 4;
            success = true;
            shattered = false;
        } else {
            success = false;
            // Above +2, refining without a Guardian Seal risks shattering the weapon
            if (!useGuardianSeal && g.refineLevel >= 2) {
                shattered = true;
                _burn(tokenId);
            } else {
                shattered = false;
            }
        }

        emit GearRefined(msg.sender, tokenId, success, shattered, shattered ? 0 : g.refineLevel);
    }

    // -------------------------------------------------------------------------
    // EIP-712 Signed Boss / Dungeon Loot Claim
    // -------------------------------------------------------------------------
    function claimLootWithSig(
        uint256 nonce,
        uint8 itemType,
        uint8 rarity,
        uint8 element,
        uint16 baseAtk,
        uint16 baseDef,
        string calldata itemName,
        uint256 matWind,
        uint256 matStone,
        uint256 matSeal,
        uint256 matEssence,
        uint256 rewardShido,
        bytes calldata signature
    ) external nonReentrant returns (uint256 tokenId) {
        require(!usedLootNonces[msg.sender][nonce], "Nonce already used");
        require(itemType <= 3 && rarity <= 3 && element <= 4, "Invalid item params");

        bytes32 structHash = keccak256(
            abi.encode(
                LOOT_CLAIM_TYPEHASH,
                msg.sender,
                nonce,
                itemType,
                rarity,
                element,
                baseAtk,
                baseDef,
                keccak256(bytes(itemName)),
                matWind,
                matStone,
                matSeal,
                matEssence,
                rewardShido
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash));
        address recovered = _recoverSigner(digest, signature);
        require(recovered == trustedSigner, "Invalid loot signature");

        usedLootNonces[msg.sender][nonce] = true;

        if (bytes(itemName).length > 0) {
            tokenId = _mintGear(msg.sender, itemType, rarity, element, baseAtk, baseDef, itemName);
        }

        if (matWind > 0) materialBalances[msg.sender][1] += matWind;
        if (matStone > 0) materialBalances[msg.sender][2] += matStone;
        if (matSeal > 0) materialBalances[msg.sender][3] += matSeal;
        if (matEssence > 0) materialBalances[msg.sender][4] += matEssence;

        uint256 paid = 0;
        if (rewardShido > 0 && address(this).balance >= rewardShido) {
            paid = rewardShido;
            (bool ok, ) = payable(msg.sender).call{value: rewardShido}("");
            require(ok, "SHIDO reward transfer failed");
        }

        emit MaterialsUpdated(msg.sender, matWind, matStone, matSeal, matEssence);
        emit LootClaimed(msg.sender, nonce, tokenId, paid);
    }

    // -------------------------------------------------------------------------
    // On-Chain Marketplace (Escrow)
    // -------------------------------------------------------------------------
    function listGear(uint256 tokenId, uint256 priceWei) external nonReentrant {
        require(ownerOf(tokenId) == msg.sender, "Not owner");
        require(priceWei > 0, "Price must be > 0");
        require(!listings[tokenId].active, "Already listed");

        _transfer(msg.sender, address(this), tokenId);
        listings[tokenId] = Listing({
            tokenId: tokenId,
            seller: msg.sender,
            price: priceWei,
            active: true
        });
        _activeListingIndex[tokenId] = _activeListingIds.length;
        _activeListingIds.push(tokenId);

        emit ItemListed(tokenId, msg.sender, priceWei);
    }

    function cancelListing(uint256 tokenId) external nonReentrant {
        Listing storage l = listings[tokenId];
        require(l.active, "Not listed");
        require(l.seller == msg.sender, "Not seller");

        l.active = false;
        _removeActiveListing(tokenId);
        _transfer(address(this), msg.sender, tokenId);

        emit ListingCancelled(tokenId, msg.sender);
    }

    function buyGear(uint256 tokenId) external payable nonReentrant {
        Listing storage l = listings[tokenId];
        require(l.active, "Not listed");
        require(msg.sender != l.seller, "Cannot buy own gear");
        require(msg.value == l.price, "Incorrect SHIDO value");

        address seller = l.seller;
        uint256 price = l.price;
        l.active = false;
        _removeActiveListing(tokenId);

        uint256 fee = (price * marketFeeBps) / 10000;
        uint256 sellerPayout = price - fee;

        _transfer(address(this), msg.sender, tokenId);

        (bool ok, ) = payable(seller).call{value: sellerPayout}("");
        require(ok, "Seller payout failed");

        emit ItemSold(tokenId, seller, msg.sender, price);
    }

    // -------------------------------------------------------------------------
    // View Helpers for Frontend (1-call RPC queries)
    // -------------------------------------------------------------------------
    function getPlayerMaterials(address player) external view returns (uint256[4] memory mats) {
        mats[0] = materialBalances[player][1];
        mats[1] = materialBalances[player][2];
        mats[2] = materialBalances[player][3];
        mats[3] = materialBalances[player][4];
    }

    function getPlayerGearIds(address player) external view returns (uint256[] memory) {
        return _ownedTokens[player];
    }

    function getActiveListings() external view returns (Listing[] memory result) {
        uint256 len = _activeListingIds.length;
        result = new Listing[](len);
        for (uint256 i = 0; i < len; i++) {
            result[i] = listings[_activeListingIds[i]];
        }
    }

    // -------------------------------------------------------------------------
    // ERC-721 Standard Implementation
    // -------------------------------------------------------------------------
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC165
            interfaceId == 0x80ac58cd || // ERC721
            interfaceId == 0x5b5e139f;   // ERC721Metadata
    }

    function balanceOf(address account) public view returns (uint256) {
        require(account != address(0), "Zero address");
        return _balances[account];
    }

    function ownerOf(uint256 tokenId) public view returns (address tokenOwner) {
        tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "Nonexistent token");
    }

    function approve(address to, uint256 tokenId) external {
        address tokenOwner = ownerOf(tokenId);
        require(to != tokenOwner, "Approval to current owner");
        require(msg.sender == tokenOwner || isApprovedForAll(tokenOwner, msg.sender), "Not authorized");
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }

    function getApproved(uint256 tokenId) public view returns (address) {
        require(_owners[tokenId] != address(0), "Nonexistent token");
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) external {
        require(operator != msg.sender, "Approve to caller");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address account, address operator) public view returns (bool) {
        return _operatorApprovals[account][operator];
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        require(_isApprovedOrOwner(msg.sender, tokenId), "Not owner or approved");
        _transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        require(_isApprovedOrOwner(msg.sender, tokenId), "Not owner or approved");
        _transfer(from, to, tokenId);
        if (to.code.length > 0) {
            (bool ok, bytes memory ret) = to.call(
                abi.encodeWithSelector(0x150b7a02, msg.sender, from, tokenId, data)
            );
            require(ok && ret.length >= 32 && abi.decode(ret, (bytes4)) == 0x150b7a02, "Unsafe ERC721 receiver");
        }
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "Nonexistent token");
        GearStats memory g = gearStats[tokenId];
        return string(
            abi.encodePacked(
                "data:application/json,{\"name\":\"",
                g.itemName,
                " +",
                _toString(g.refineLevel),
                "\",\"attributes\":[{\"trait_type\":\"ATK\",\"value\":",
                _toString(g.baseAtk),
                "},{\"trait_type\":\"DEF\",\"value\":",
                _toString(g.baseDef),
                "}]}"
            )
        );
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------
    function _mintGear(
        address to,
        uint8 itemType,
        uint8 rarity,
        uint8 element,
        uint16 baseAtk,
        uint16 baseDef,
        string memory itemName
    ) internal returns (uint256 tokenId) {
        require(to != address(0), "Mint to zero");
        tokenId = nextTokenId++;

        _balances[to] += 1;
        _owners[tokenId] = to;
        _addTokenToOwnerEnumeration(to, tokenId);

        gearStats[tokenId] = GearStats({
            itemType: itemType,
            rarity: rarity,
            element: element,
            refineLevel: 0,
            baseAtk: baseAtk,
            baseDef: baseDef,
            mintedAt: uint64(block.timestamp),
            itemName: itemName
        });

        emit Transfer(address(0), to, tokenId);
        emit GearMinted(to, tokenId, itemName, itemType, rarity, element);
    }

    function _burn(uint256 tokenId) internal {
        address tokenOwner = ownerOf(tokenId);
        delete _tokenApprovals[tokenId];
        _balances[tokenOwner] -= 1;
        delete _owners[tokenId];
        _removeTokenFromOwnerEnumeration(tokenOwner, tokenId);
        delete gearStats[tokenId];
        emit Transfer(tokenOwner, address(0), tokenId);
    }

    function _transfer(address from, address to, uint256 tokenId) internal {
        require(ownerOf(tokenId) == from, "Wrong from");
        require(to != address(0), "Zero recipient");

        delete _tokenApprovals[tokenId];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;

        _removeTokenFromOwnerEnumeration(from, tokenId);
        _addTokenToOwnerEnumeration(to, tokenId);

        emit Transfer(from, to, tokenId);
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address tokenOwner = ownerOf(tokenId);
        return (spender == tokenOwner || getApproved(tokenId) == spender || isApprovedForAll(tokenOwner, spender));
    }

    function _addTokenToOwnerEnumeration(address to, uint256 tokenId) internal {
        _ownedTokensIndex[tokenId] = _ownedTokens[to].length;
        _ownedTokens[to].push(tokenId);
    }

    function _removeTokenFromOwnerEnumeration(address from, uint256 tokenId) internal {
        uint256 lastIndex = _ownedTokens[from].length - 1;
        uint256 tokenIndex = _ownedTokensIndex[tokenId];
        if (tokenIndex != lastIndex) {
            uint256 lastTokenId = _ownedTokens[from][lastIndex];
            _ownedTokens[from][tokenIndex] = lastTokenId;
            _ownedTokensIndex[lastTokenId] = tokenIndex;
        }
        _ownedTokens[from].pop();
        delete _ownedTokensIndex[tokenId];
    }

    function _removeActiveListing(uint256 tokenId) internal {
        uint256 lastIndex = _activeListingIds.length - 1;
        uint256 idx = _activeListingIndex[tokenId];
        if (idx != lastIndex) {
            uint256 lastId = _activeListingIds[lastIndex];
            _activeListingIds[idx] = lastId;
            _activeListingIndex[lastId] = idx;
        }
        _activeListingIds.pop();
        delete _activeListingIndex[tokenId];
    }

    function _refineChance(uint8 level) internal pure returns (uint256) {
        if (level == 0) return 95;
        if (level == 1) return 85;
        if (level == 2) return 75;
        if (level == 3) return 60;
        if (level == 4) return 45;
        if (level == 5) return 30;
        return 20;
    }

    function _pseudoRandom(address actor) internal returns (uint256) {
        _rngNonces[actor] += 1;
        return uint256(
            keccak256(
                abi.encodePacked(
                    block.prevrandao,
                    block.timestamp,
                    actor,
                    _rngNonces[actor]
                )
            )
        );
    }

    function _recoverSigner(bytes32 digest, bytes memory sig) internal pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(sig, 32))
            s := mload(add(sig, 64))
            v := byte(0, mload(add(sig, 96)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);
        return ecrecover(digest, v, r, s);
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
