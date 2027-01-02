using System.Text.Json;
using Microsoft.JSInterop;
using MonopolyVN.Core.Models;
using MonopolyVN.Web.Services;

namespace MonopolyVN.Tests;

public class OnlineRoomServiceTests
{
    private sealed class RecordingJs : IJSRuntime
    {
        public List<(string Method, object?[] Args)> Calls { get; } = [];
        public bool CanSend { get; set; } = true;
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
            => InvokeAsync<TValue>(identifier, CancellationToken.None, args);
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken token, object?[]? args)
        {
            Calls.Add((identifier, args ?? []));
            return ValueTask.FromResult(typeof(TValue) == typeof(bool) ? (TValue)(object)CanSend : default!);
        }
        public string LastPayload(string type)
            => Calls.Where(c => c.Method is "klinePeer.broadcast" or "klinePeer.sendToPeer")
                .Select(c => c.Args.LastOrDefault() as string)
                .Last(json => json is not null && JsonDocument.Parse(json).RootElement.GetProperty("type").GetString() == type)!;
    }

    private static string Join(string peerId, string name = "Người chơi 1")
        => JsonSerializer.Serialize(new { type = "join", player = new PlayerSetup { Id = peerId, Name = name } });

    [Fact]
    public async Task NewRoom_AfterPreviousMatch_RegistersGuestsAndSendsCurrentRules()
    {
        var js = new RecordingJs();
        using var session = new GameSessionService(js);
        using var host = new OnlineRoomService(js, session);
        await host.StartHostAsync();
        await host.OnHostReceiveMessage("old-guest", Join("old-guest"));
        await host.StartGameAsync();
        Assert.True(host.IsInMatch);
        Assert.NotNull(session.State);

        host.LeaveRoom();
        await host.StartHostAsync();
        Assert.False(host.IsInMatch);
        Assert.Null(session.State);
        await host.SetLobbyConfigAsync(new() { UnlimitedHotels = true, JailBail = 1750 });
        await host.OnHostReceiveMessage("new-guest", Join("new-guest"));
        Assert.Equal(2, host.LobbyPlayers.Count);
        using var payload = JsonDocument.Parse(js.LastPayload("lobby"));
        var config = payload.RootElement.GetProperty("config").Deserialize<GameConfig>()!;
        Assert.True(config.UnlimitedHotels);
        Assert.False(config.UnlimitedHouses);
        Assert.Equal(1750, config.JailBail);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task LobbyAndMatch_TransmitAllNewRules_AndGuestCannotOverwrite(bool houses, bool hotels)
    {
        var hostJs = new RecordingJs();
        var guestJs = new RecordingJs();
        using var hostSession = new GameSessionService(hostJs);
        using var guestSession = new GameSessionService(guestJs);
        using var host = new OnlineRoomService(hostJs, hostSession);
        using var guest = new OnlineRoomService(guestJs, guestSession);
        // A local match must not suppress guest navigation into the online match.
        await guestSession.StartNewGameAsync(BoardAndScalingTests.MakePlayers(2), new());
        await host.StartHostAsync();
        await guest.JoinRoomAsync(host.RoomCode);
        Assert.Null(guestSession.State);
        var rules = P3RulesTests.CustomRules();
        rules.UnlimitedHouses = houses;
        rules.UnlimitedHotels = hotels;
        rules.JailBail = 1750;
        rules.EnablePlayerLoans = false;
        rules.EnableAdvancedTrades = false;
        await host.SetLobbyConfigAsync(rules);
        await host.OnHostReceiveMessage("guest", Join("guest"));
        var lobbyPayload = hostJs.LastPayload("lobby");
        guest.OnGuestReceiveMessage(lobbyPayload);
        Assert.Equal(JsonSerializer.Serialize(host.LobbyConfig), JsonSerializer.Serialize(guest.LobbyConfig));
        Assert.Equal(2, guest.LobbyPlayers.Count);
        await guest.SetLobbyConfigAsync(new() { JailBail = 10 });
        Assert.Equal(1750, guest.LobbyConfig.JailBail);

        var navigations = 0;
        guest.NavigateToGameRequested += () => navigations++;
        await host.StartGameAsync();
        guest.OnGuestReceiveMessage(hostJs.LastPayload("state"));
        Assert.True(guest.IsInMatch);
        Assert.Equal(1, navigations);
        Assert.Equal(JsonSerializer.Serialize(hostSession.State!.Config), JsonSerializer.Serialize(guestSession.State!.Config));
        Assert.Equal(houses, guestSession.State.Config.UnlimitedHouses);
        Assert.Equal(hotels, guestSession.State.Config.UnlimitedHotels);
        // Stale lobby data cannot replace the in-match configuration.
        guest.OnGuestReceiveMessage(lobbyPayload.Replace("1750", "10"));
        Assert.Equal(1750, guest.LobbyConfig.JailBail);
        await host.SetLobbyConfigAsync(new() { JailBail = 10 });
        Assert.Equal(1750, host.LobbyConfig.JailBail);
    }

    [Fact]
    public async Task Reconnect_UsesPeerIdentity_WhenNamesAreIdentical_AndRestoresRules()
    {
        var js = new RecordingJs();
        using var session = new GameSessionService(js);
        using var host = new OnlineRoomService(js, session);
        await host.StartHostAsync();
        var rules = P3RulesTests.CustomRules();
        rules.UnlimitedHouses = true;
        rules.JailBail = 1250;
        await host.SetLobbyConfigAsync(rules);
        await host.OnHostReceiveMessage("first", Join("first"));
        await host.OnHostReceiveMessage("second", Join("second"));
        await host.StartGameAsync();
        host.OnGuestDisconnected("first");
        host.OnGuestDisconnected("second");
        await host.OnHostReceiveMessage("second", Join("second"));
        Assert.True(session.Engine!.GetPlayer("first")!.IsDisconnected);
        Assert.False(session.Engine.GetPlayer("second")!.IsDisconnected);
        using var welcome = JsonDocument.Parse(js.LastPayload("welcome"));
        Assert.Equal("second", welcome.RootElement.GetProperty("playerId").GetString());
        var restored = MonopolyVN.Core.Engine.MonopolyEngine.LoadFromJson(welcome.RootElement.GetProperty("stateJson").GetString()!)!;
        Assert.True(restored.State.Config.UnlimitedHouses);
        Assert.Equal(1250, restored.State.Config.JailBail);
        Assert.Equal(JsonSerializer.Serialize(rules), JsonSerializer.Serialize(restored.State.Config));
        var welcomeCount = js.Calls.Count(c => c.Method == "klinePeer.sendToPeer");
        await host.OnHostReceiveMessage("stranger", Join("stranger"));
        Assert.Equal(welcomeCount, js.Calls.Count(c => c.Method == "klinePeer.sendToPeer"));
    }

    [Fact]
    public async Task LeftRoom_IgnoresLateTransportCallbacks_AndPreservesSavedGame()
    {
        var js = new RecordingJs();
        using var session = new GameSessionService(js);
        using var room = new OnlineRoomService(js, session);
        await session.StartNewGameAsync(BoardAndScalingTests.MakePlayers(2), new());
        Assert.True(session.HasSavedGame);
        await room.JoinRoomAsync("SG1234");
        Assert.True(session.HasSavedGame);
        room.LeaveRoom();
        room.OnGuestReceiveMessage(JsonSerializer.Serialize(new { type = "lobby", players = new[] { new PlayerSetup() }, config = new GameConfig { JailBail = 1234 } }));
        await room.OnGuestConnected("late");
        room.OnPeerError("late error");
        Assert.False(room.HasActiveRoom);
        Assert.Empty(room.LobbyPlayers);
        Assert.Null(session.State);
        Assert.Null(session.LocalPlayerId);
        Assert.True(session.HasSavedGame);
        Assert.Empty(room.Error);
    }
}
