using MonopolyVN.Core.Data;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.Engine;

/// <summary>
/// Builds either the standard 40-tile (11x11) HCM board or a dynamically expanded square board
/// (40 + 4*E tiles, (11+E)x(11+E)) adding 2 properties + 1 Chance + 1 Community Chest per extra player.
/// </summary>
public static class DynamicBoardBuilder
{
    public static GameState CreateGame(
        IReadOnlyList<PlayerSetup> playerSetups,
        GameConfig config,
        int? seed = null)
    {
        if (playerSetups.Count < 2)
            throw new ArgumentException("Cần ít nhất 2 người chơi để bắt đầu ván đấu.", nameof(playerSetups));

        var actualSeed = seed ?? Random.Shared.Next();
        var rng = new Random(actualSeed);

        var baseBoard = JsonBoardLoader.LoadBaseBoard();
        var expansion = JsonBoardLoader.LoadExpansionLandmarks();
        var cardData = JsonBoardLoader.LoadCards();

        var extraPlayers = config.EnableDynamicBoardScaling
            ? Math.Max(0, playerSetups.Count - 4)
            : 0;

        var colorGroups = baseBoard.ColorGroups
            .Select(g => new ColorGroup { Id = g.Id, Name = g.Name, ColorHex = g.ColorHex, HouseCost = g.HouseCost })
            .ToList();

        var sides = new List<List<BoardTile>>
        {
            baseBoard.Tiles.Skip(1).Take(9).Select(CloneTile).ToList(),
            baseBoard.Tiles.Skip(11).Take(9).Select(CloneTile).ToList(),
            baseBoard.Tiles.Skip(21).Take(9).Select(CloneTile).ToList(),
            baseBoard.Tiles.Skip(31).Take(9).Select(CloneTile).ToList()
        };

        var expansionCursor = 0;
        for (var e = 0; e < extraPlayers; e++)
        {
            var groupId = $"exp_{e / 2 + 1}";
            if (colorGroups.All(g => g.Id != groupId))
            {
                var hue = ((e / 2) * 137.508 + 25.0) % 360.0;
                var houseCost = 1000 + ((e / 2) % 3) * 500;
                colorGroups.Add(new ColorGroup
                {
                    Id = groupId,
                    Name = $"Khu Mở Rộng {e / 2 + 1}",
                    ColorHex = CharacterSkinCatalog.HslToHex(hue, 70, 52),
                    HouseCost = houseCost
                });
            }

            var group = colorGroups.First(g => g.Id == groupId);
            // 2 new properties + 1 Chance + 1 Community Chest distributed across the 4 sides
            var propA = CreateExpansionProperty(expansion, ref expansionCursor, group, sideHint: (e + 0) % 4);
            var propB = CreateExpansionProperty(expansion, ref expansionCursor, group, sideHint: (e + 2) % 4);
            var chanceTile = new BoardTile
            {
                Name = "Cơ Hội",
                District = "Rút thẻ",
                Type = TileType.Chance,
                Scenery = SceneryType.Special,
                LandmarkKey = "chance"
            };
            var chestTile = new BoardTile
            {
                Name = "Khí Vận",
                District = "Rút thẻ",
                Type = TileType.CommunityChest,
                Scenery = SceneryType.Special,
                LandmarkKey = "chest"
            };

            // Rotate which side receives which type so all 4 sides stay balanced
            var offset = e % 4;
            InsertMiddle(sides[(0 + offset) % 4], propA);
            InsertMiddle(sides[(1 + offset) % 4], chanceTile);
            InsertMiddle(sides[(2 + offset) % 4], propB);
            InsertMiddle(sides[(3 + offset) % 4], chestTile);
        }

        // Reassemble board clockwise with dynamic corner indices
        var allTiles = new List<BoardTile>(40 + 4 * extraPlayers);
        var goCorner = CloneTile(baseBoard.Tiles[0]);
        var jailCorner = CloneTile(baseBoard.Tiles[10]);
        var parkingCorner = CloneTile(baseBoard.Tiles[20]);
        var gotoJailCorner = CloneTile(baseBoard.Tiles[30]);

        allTiles.Add(goCorner);
        allTiles.AddRange(sides[0]);
        var jailIndex = allTiles.Count;
        allTiles.Add(jailCorner);
        allTiles.AddRange(sides[1]);
        var parkingIndex = allTiles.Count;
        allTiles.Add(parkingCorner);
        allTiles.AddRange(sides[2]);
        var gotoJailIndex = allTiles.Count;
        allTiles.Add(gotoJailCorner);
        allTiles.AddRange(sides[3]);

        var properties = new Dictionary<int, PropertyState>();
        for (var i = 0; i < allTiles.Count; i++)
        {
            allTiles[i].Index = i;
            if (allTiles[i].IsOwnable)
                properties[i] = new PropertyState { TileIndex = i };
        }

        var players = new List<PlayerState>(playerSetups.Count);
        for (var i = 0; i < playerSetups.Count; i++)
        {
            var s = playerSetups[i];
            players.Add(new PlayerState
            {
                Id = string.IsNullOrWhiteSpace(s.Id) ? $"p{i + 1}" : s.Id,
                Name = string.IsNullOrWhiteSpace(s.Name) ? $"Người chơi {i + 1}" : s.Name.Trim(),
                SkinId = string.IsNullOrWhiteSpace(s.SkinId) ? CharacterSkinCatalog.All[i % CharacterSkinCatalog.All.Count].Id : s.SkinId,
                ColorHex = string.IsNullOrWhiteSpace(s.ColorHex) ? CharacterSkinCatalog.GenerateColor(i) : s.ColorHex,
                IsBot = s.IsBot,
                BotDifficulty = s.BotDifficulty,
                Money = config.StartingMoney,
                Position = 0
            });
        }

        var (chanceDeck, chestDeck) = ProceduralCardComposer.BuildDecks(
            cardData,
            allTiles,
            config.CustomCards,
            playerSetups.Count,
            rng);

        var baseBank = Math.Max(50_000, config.CustomBankBaseMoney);
        var bankPool = baseBank + Math.Max(0, playerSetups.Count - 4) * GameConfig.BankMoneyPerExtraPlayer;
        var initialBankCash = Math.Max(0, bankPool - players.Count * config.StartingMoney);

        var state = new GameState
        {
            SaveVersion = GameState.CurrentSaveVersion,
            RngSeed = actualSeed,
            Config = config,
            BoardSideLength = 11 + extraPlayers,
            GoIndex = 0,
            JailIndex = jailIndex,
            FreeParkingIndex = parkingIndex,
            GoToJailIndex = gotoJailIndex,
            ColorGroups = colorGroups,
            Tiles = allTiles,
            Properties = properties,
            Players = players,
            BankMoney = initialBankCash,
            MarketSecondsUntilNextCheck = Math.Max(30, config.MarketCheckIntervalSeconds),
            HousesRemaining = 32 + extraPlayers * 8,
            HotelsRemaining = 12 + extraPlayers * 3,
            ChanceDeck = chanceDeck,
            CommunityChestDeck = chestDeck
        };

        BoardLayoutCalculator.ApplyLayout(state);

        state.Events.Add(new GameEvent
        {
            Type = GameEventType.Info,
            Message = $"Bắt đầu ván đấu với {players.Count} người chơi trên bàn cờ {allTiles.Count} ô ({BoardLayoutCalculator.GetShapeLabel(config.BoardShape)})."
        });

        return state;
    }

    private static void InsertMiddle(List<BoardTile> side, BoardTile tile)
    {
        var idx = Math.Clamp(side.Count / 2, 0, side.Count);
        side.Insert(idx, tile);
    }

    private static BoardTile CreateExpansionProperty(
        List<ExpansionLandmark> catalog,
        ref int cursor,
        ColorGroup group,
        int sideHint)
    {
        string name, district, key;
        SceneryType scenery;

        if (cursor < catalog.Count)
        {
            var lm = catalog[cursor];
            name = lm.Name;
            district = lm.District;
            scenery = lm.Scenery;
            key = lm.LandmarkKey;
        }
        else
        {
            var autoNum = cursor - catalog.Count + 1;
            name = $"Khu Đô Thị Mới {autoNum}";
            district = $"Khu Mở Rộng {(autoNum - 1) / 4 + 1}";
            scenery = (SceneryType)(autoNum % 8);
            key = $"auto_city_{autoNum}";
        }
        cursor++;

        var basePrice = 1200 + sideHint * 600 + (cursor % 3) * 200;
        var baseRent = Math.Max(80, basePrice / 12);

        return new BoardTile
        {
            Name = name,
            District = district,
            Type = TileType.Property,
            Scenery = scenery,
            LandmarkKey = key,
            ColorGroupId = group.Id,
            Price = basePrice,
            HouseCost = group.HouseCost,
            Rents =
            [
                baseRent,
                baseRent * 5,
                baseRent * 14,
                baseRent * 36,
                baseRent * 50,
                baseRent * 65
            ]
        };
    }

    private static BoardTile CloneTile(BoardTile t) => new()
    {
        Index = t.Index,
        Name = t.Name,
        District = t.District,
        Type = t.Type,
        Scenery = t.Scenery,
        LandmarkKey = t.LandmarkKey,
        ColorGroupId = t.ColorGroupId,
        Price = t.Price,
        Rents = [.. t.Rents],
        HouseCost = t.HouseCost,
        TaxAmount = t.TaxAmount
    };
}
