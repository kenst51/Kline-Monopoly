using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.Data;

public sealed class BaseBoardFile
{
    public List<ColorGroup> ColorGroups { get; set; } = [];
    public List<BoardTile> Tiles { get; set; } = [];
}

public sealed class ExpansionLandmark
{
    public string Name { get; set; } = string.Empty;
    public string District { get; set; } = string.Empty;
    public SceneryType Scenery { get; set; } = SceneryType.City;
    public string LandmarkKey { get; set; } = string.Empty;
}

public static class JsonBoardLoader
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    public static BaseBoardFile LoadBaseBoard()
        => ReadEmbedded<BaseBoardFile>("MonopolyVN.Core.Data.hcm-board.json");

    public static List<ExpansionLandmark> LoadExpansionLandmarks()
        => ReadEmbedded<List<ExpansionLandmark>>("MonopolyVN.Core.Data.hcm-expansion.json");

    public static CardDataFile LoadCards()
        => ReadEmbedded<CardDataFile>("MonopolyVN.Core.Data.hcm-cards.json");

    private static T ReadEmbedded<T>(string resourceName)
    {
        var assembly = Assembly.GetExecutingAssembly();
        using var stream = assembly.GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"Missing embedded resource: {resourceName}");
        return JsonSerializer.Deserialize<T>(stream, JsonOptions)
            ?? throw new InvalidOperationException($"Failed to deserialize resource: {resourceName}");
    }
}
