using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.Engine;

/// <summary>
/// Composes fresh Chance and Community Chest cards dynamically when player count grows beyond 4,
/// combining idea atoms from hcm-cards.json with real expansion tiles on the board.
/// </summary>
public static class ProceduralCardComposer
{
    public static (List<CardDefinition> Chance, List<CardDefinition> CommunityChest) BuildDecks(
        CardDataFile baseData,
        IReadOnlyList<BoardTile> boardTiles,
        IReadOnlyList<CardDefinition> customCards,
        int playerCount,
        Random rng)
    {
        var chance = baseData.Chance.Select(CloneCard).ToList();
        var chest = baseData.CommunityChest.Select(CloneCard).ToList();

        foreach (var custom in customCards)
        {
            var copy = CloneCard(custom);
            copy.IsCustom = true;
            if (copy.Deck == CardDeckType.Chance) chance.Add(copy);
            else chest.Add(copy);
        }

        var extraPlayers = Math.Max(0, playerCount - 4);
        if (extraPlayers > 0)
        {
            var expansionProps = boardTiles
                .Where(t => t.Type == TileType.Property && !string.IsNullOrEmpty(t.LandmarkKey))
                .ToList();

            var cardsToAddPerDeck = extraPlayers * 3;
            for (var i = 0; i < cardsToAddPerDeck; i++)
            {
                chance.Add(ComposeCard(CardDeckType.Chance, baseData.IdeaAtoms, expansionProps, rng, i));
                chest.Add(ComposeCard(CardDeckType.CommunityChest, baseData.IdeaAtoms, expansionProps, rng, i));
            }

            // Keep jail card ratio balanced as player count scales
            var extraJailCards = extraPlayers / 4;
            for (var j = 0; j < extraJailCards; j++)
            {
                var story = Pick(baseData.IdeaAtoms.JailCardStories, rng, "Giấy bảo lãnh đặc biệt TP.HCM.");
                var deck = j % 2 == 0 ? chance : chest;
                deck.Add(new CardDefinition
                {
                    Id = $"gen_jail_{j + 1}",
                    Deck = j % 2 == 0 ? CardDeckType.Chance : CardDeckType.CommunityChest,
                    Title = "Thẻ Ra Tù Miễn Phí",
                    Description = $"{story} Giữ thẻ để ra tù miễn phí, giao dịch hoặc bán lại 500K.",
                    Effect = CardEffectType.GetOutOfJail,
                    IsGenerated = true
                });
            }
        }

        Shuffle(chance, rng);
        Shuffle(chest, rng);
        return (chance, chest);
    }

    private static CardDefinition ComposeCard(
        CardDeckType deck,
        CardIdeaAtoms atoms,
        IReadOnlyList<BoardTile> properties,
        Random rng,
        int seedIndex)
    {
        var id = $"gen_{(deck == CardDeckType.Chance ? "ch" : "cc")}_{seedIndex + 1}_{rng.Next(100, 999)}";
        var roll = rng.Next(7);

        return roll switch
        {
            0 when properties.Count > 0 => CreateVisitTileCard(id, deck, properties[rng.Next(properties.Count)]),
            1 => CreatePropertyBonusCard(id, deck, atoms, rng),
            2 => CreateRichestSponsorCard(id, deck, rng),
            3 => CreateMoveRelativeCard(id, deck, atoms, rng),
            4 => CreateSocialCard(id, deck, atoms, rng),
            5 => CreateCashCard(id, deck, atoms, positive: rng.Next(2) == 0, rng),
            _ => CreateCashCard(id, deck, atoms, positive: true, rng)
        };
    }

    private static CardDefinition CreateVisitTileCard(string id, CardDeckType deck, BoardTile target)
        => new()
        {
            Id = id,
            Deck = deck,
            Title = $"Khảo Sát {target.Name}",
            Description = $"Đội ngũ mời bạn ghé thăm dự án tại {target.Name} ({target.District}). Di chuyển tới ô này.",
            Effect = CardEffectType.MoveToTile,
            TargetTileIndex = target.Index,
            TargetLandmarkKey = target.LandmarkKey,
            GrantGoBonus = true,
            IsGenerated = true
        };

    private static CardDefinition CreatePropertyBonusCard(string id, CardDeckType deck, CardIdeaAtoms atoms, Random rng)
    {
        var rate = new[] { 100, 150, 200 }[rng.Next(3)];
        var ctx = Pick(atoms.PropertyBonusContexts, rng, "Hạ tầng đô thị phát triển đồng bộ");
        return new()
        {
            Id = id,
            Deck = deck,
            Title = "Thưởng Theo Danh Mục Đất",
            Description = $"{ctx}. Nhận {rate}K cho mỗi bất động sản bạn đang sở hữu.",
            Effect = CardEffectType.CollectPerOwnedProperty,
            Amount = rate,
            IsGenerated = true
        };
    }

    private static CardDefinition CreateRichestSponsorCard(string id, CardDeckType deck, Random rng)
    {
        var amount = new[] { 250, 300, 400, 500 }[rng.Next(4)];
        return new()
        {
            Id = id,
            Deck = deck,
            Title = "Quỹ Hỗ Trợ Khởi Nghiệp",
            Description = $"Người đang nắm giữ nhiều tiền mặt nhất trên bàn cờ tài trợ cho bạn {amount}K.",
            Effect = CardEffectType.RichestPlayerPays,
            Amount = amount,
            IsGenerated = true
        };
    }

    private static CardDefinition CreateMoveRelativeCard(string id, CardDeckType deck, CardIdeaAtoms atoms, Random rng)
    {
        var forward = rng.Next(2) == 0;
        var steps = rng.Next(2, 6);
        var ctx = Pick(atoms.MovementContexts, rng, "Điều chỉnh lộ trình qua trung tâm thành phố");
        return new()
        {
            Id = id,
            Deck = deck,
            Title = forward ? $"Tăng Tốc +{steps} Ô" : $"Đi Đường Vòng -{steps} Ô",
            Description = $"{ctx}. {(forward ? "Tiến lên" : "Lùi lại")} {steps} ô.",
            Effect = CardEffectType.MoveRelative,
            Amount = forward ? steps : -steps,
            GrantGoBonus = forward,
            IsGenerated = true
        };
    }

    private static CardDefinition CreateSocialCard(string id, CardDeckType deck, CardIdeaAtoms atoms, Random rng)
    {
        var collect = rng.Next(2) == 0;
        var amount = new[] { 100, 150, 200, 250 }[rng.Next(4)];
        var ctx = collect
            ? Pick(atoms.SocialCollectContexts, rng, "Hoạt động cộng đồng thu hút đông người tham gia")
            : Pick(atoms.SocialPayContexts, rng, "Góp quỹ giao lưu cuối tuần");
        return new()
        {
            Id = id,
            Deck = deck,
            Title = collect ? "Doanh Thu Tập Thể" : "Chi Phí Giao Lưu",
            Description = $"{ctx}. {(collect ? "Thu" : "Trả")} {amount}K {(collect ? "từ" : "cho")} mỗi người chơi khác.",
            Effect = collect ? CardEffectType.CollectFromEachPlayer : CardEffectType.PayEachPlayer,
            Amount = amount,
            IsGenerated = true
        };
    }

    private static CardDefinition CreateCashCard(string id, CardDeckType deck, CardIdeaAtoms atoms, bool positive, Random rng)
    {
        var amount = positive
            ? new[] { 300, 500, 750, 1000, 1250 }[rng.Next(5)]
            : new[] { 150, 250, 350, 450, 600 }[rng.Next(5)];
        var ctx = positive
            ? Pick(atoms.PositiveContexts, rng, "Khoản đầu tư sinh lời ổn định")
            : Pick(atoms.NegativeContexts, rng, "Phát sinh chi phí bảo trì bất ngờ");
        return new()
        {
            Id = id,
            Deck = deck,
            Title = positive ? "Tin Vui Tài Chính" : "Chi Phí Phát Sinh",
            Description = $"{ctx}. {(positive ? "Nhận" : "Chi")} {amount:N0}K.",
            Effect = positive ? CardEffectType.AddMoney : CardEffectType.PayMoney,
            Amount = amount,
            IsGenerated = true
        };
    }

    private static string Pick(List<string> list, Random rng, string fallback)
        => list.Count == 0 ? fallback : list[rng.Next(list.Count)];

    public static CardDefinition CloneCard(CardDefinition c) => new()
    {
        Id = c.Id,
        Deck = c.Deck,
        Title = c.Title,
        Description = c.Description,
        Effect = c.Effect,
        Amount = c.Amount,
        SecondaryAmount = c.SecondaryAmount,
        TargetTileIndex = c.TargetTileIndex,
        TargetLandmarkKey = c.TargetLandmarkKey,
        NearestTileType = c.NearestTileType,
        GrantGoBonus = c.GrantGoBonus,
        IsCustom = c.IsCustom,
        IsGenerated = c.IsGenerated
    };

    public static void Shuffle<T>(IList<T> items, Random rng)
    {
        for (var i = items.Count - 1; i > 0; i--)
        {
            var j = rng.Next(i + 1);
            (items[i], items[j]) = (items[j], items[i]);
        }
    }
}
