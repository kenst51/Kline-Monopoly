namespace MonopolyVN.Core.Models;

public enum CardDeckType
{
    Chance,
    CommunityChest
}

public enum CardEffectType
{
    AddMoney,
    PayMoney,
    MoveToTile,
    MoveToNearestType,
    MoveRelative,
    GoToJail,
    GetOutOfJail,
    PayPerBuilding,
    CollectFromEachPlayer,
    PayEachPlayer,
    CollectPerOwnedProperty,
    RichestPlayerPays
}

public sealed class CardDefinition
{
    public string Id { get; set; } = string.Empty;
    public CardDeckType Deck { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public CardEffectType Effect { get; set; }
    public int Amount { get; set; }
    /// <summary>Secondary amount (e.g. hotel fee in PayPerBuilding, or extra cash in MoveRelative).</summary>
    public int SecondaryAmount { get; set; }
    public int TargetTileIndex { get; set; } = -1;
    public string? TargetLandmarkKey { get; set; }
    public TileType? NearestTileType { get; set; }
    public bool GrantGoBonus { get; set; } = true;
    public bool IsCustom { get; set; }
    public bool IsGenerated { get; set; }
}

public sealed class CardIdeaAtoms
{
    public List<string> PositiveContexts { get; set; } = [];
    public List<string> NegativeContexts { get; set; } = [];
    public List<string> MovementContexts { get; set; } = [];
    public List<string> SocialCollectContexts { get; set; } = [];
    public List<string> SocialPayContexts { get; set; } = [];
    public List<string> PropertyBonusContexts { get; set; } = [];
    public List<string> JailCardStories { get; set; } = [];
}

public sealed class CardDataFile
{
    public List<CardDefinition> Chance { get; set; } = [];
    public List<CardDefinition> CommunityChest { get; set; } = [];
    public CardIdeaAtoms IdeaAtoms { get; set; } = new();
}
