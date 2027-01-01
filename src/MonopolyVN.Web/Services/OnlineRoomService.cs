using System.Text.Json;
using Microsoft.JSInterop;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Web.Services;

/// <summary>
/// Lives for the entire WASM browser session so WebRTC PeerJS connections and JSInvokable callbacks
/// stay alive across navigation from OnlineLobby to GameBoard.
/// </summary>
public sealed class OnlineRoomService : IDisposable
{
    private readonly IJSRuntime _js;
    private readonly GameSessionService _session;
    private readonly Dictionary<string, string> _peerToPlayerId = [];
    private DotNetObjectReference<OnlineRoomService>? _selfRef;

    public string RoomCode { get; private set; } = string.Empty;
    public bool HasActiveRoom => !string.IsNullOrEmpty(RoomCode);
    public bool IsInMatch => _session.IsOnlineMode && _session.State is not null;
    public bool IsHost { get; private set; }
    public string Status { get; private set; } = "Đang khởi tạo kết nối...";
    public string ConnectionMode { get; private set; } = "connecting"; // direct | relay | connecting | error
    public string Error { get; private set; } = string.Empty;
    public List<PlayerSetup> LobbyPlayers { get; private set; } = [];
    public GameConfig LobbyConfig { get; private set; } = new();

    public event Action? Changed;
    public event Action? NavigateToGameRequested;

    public OnlineRoomService(IJSRuntime js, GameSessionService session)
    {
        _js = js;
        _session = session;
    }

    public async Task EnsureHostAsync()
    {
        if (HasActiveRoom && IsHost)
        {
            await SyncLocalProfileToRoomAsync();
            Notify();
            return;
        }
        await StartHostAsync();
    }

    public async Task EnsureJoinAsync(string joinCode)
    {
        var normalized = joinCode.Trim().ToUpperInvariant();
        if (HasActiveRoom && !IsHost && string.Equals(RoomCode, normalized, StringComparison.OrdinalIgnoreCase))
        {
            await SyncLocalProfileToRoomAsync();
            Notify();
            return;
        }
        await JoinRoomAsync(normalized);
    }

    public async Task SyncLocalProfileToRoomAsync()
    {
        if (!HasActiveRoom) return;
        var myId = _session.LocalPlayerId ?? (IsHost ? "host_p1" : string.Empty);
        if (IsHost)
        {
            var me = LobbyPlayers.FirstOrDefault(p => p.IsHost || p.Id == myId);
            if (me is not null)
            {
                me.Name = _session.LocalProfile.Name;
                me.SkinId = _session.LocalProfile.SkinId;
                me.ColorHex = _session.LocalProfile.ColorHex;
                await BroadcastLobbyAsync();
                Notify();
            }
        }
        else if (!string.IsNullOrEmpty(myId))
        {
            var payload = JsonSerializer.Serialize(new
            {
                type = "update_profile",
                player = new PlayerSetup
                {
                    Id = myId,
                    Name = _session.LocalProfile.Name,
                    SkinId = _session.LocalProfile.SkinId,
                    ColorHex = _session.LocalProfile.ColorHex
                }
            });
            try { await _js.InvokeVoidAsync("klinePeer.sendToHost", payload); } catch { }
        }
    }

    public async Task StartHostAsync()
    {
        LeaveRoom();
        IsHost = true;
        RoomCode = GenerateCode();
        Status = "Đang khởi tạo phòng...";
        ConnectionMode = "connecting";
        Error = string.Empty;
        LobbyConfig = new GameConfig();
        LobbyPlayers =
        [
            new PlayerSetup
            {
                Id = "host_p1",
                Name = _session.LocalProfile.Name,
                SkinId = _session.LocalProfile.SkinId,
                ColorHex = _session.LocalProfile.ColorHex,
                IsHost = true,
                IsBot = false
            }
        ];

        _session.IsOnlineMode = true;
        _session.IsOnlineHost = true;
        _session.RoomCode = RoomCode;
        _session.LocalPlayerId = "host_p1";
        _session.OnOnlineStateSyncRequested = BroadcastStateAsync;
        _session.OnOnlineActionSend = null;
        _session.OnOnlineChatSend = null;

        _selfRef = DotNetObjectReference.Create(this);
        var ok = await _js.InvokeAsync<bool>("klinePeer.createHost", RoomCode, _selfRef);
        if (!ok) Error = "Trình duyệt chưa tải được PeerJS (kiểm tra kết nối mạng).";
        Notify();
    }

    public async Task JoinRoomAsync(string joinCode)
    {
        LeaveRoom();
        IsHost = false;
        RoomCode = joinCode.Trim().ToUpperInvariant();
        Status = "Đang kết nối tới chủ phòng...";
        ConnectionMode = "connecting";
        Error = string.Empty;
        LobbyPlayers = [];

        _session.IsOnlineMode = true;
        _session.IsOnlineHost = false;
        _session.RoomCode = RoomCode;
        _session.OnOnlineStateSyncRequested = null;
        _session.OnOnlineChatSend = SendGuestChat;
        _session.OnOnlineActionSend = SendGuestActionAsync;

        _selfRef = DotNetObjectReference.Create(this);
        var ok = await _js.InvokeAsync<bool>("klinePeer.joinRoom", RoomCode, _selfRef);
        if (!ok) Error = "Trình duyệt chưa tải được PeerJS (kiểm tra kết nối mạng).";
        Notify();
    }

    public void LeaveRoom()
    {
        try { _ = _js.InvokeVoidAsync("klinePeer.dispose"); } catch { }
        _selfRef?.Dispose();
        _selfRef = null;
        _peerToPlayerId.Clear();
        _session.OnOnlineStateSyncRequested = null;
        _session.OnOnlineActionSend = null;
        _session.OnOnlineChatSend = null;
        _session.IsOnlineMode = false;
        _session.RoomCode = null;
        RoomCode = string.Empty;
        LobbyPlayers = [];
        Error = string.Empty;
        Notify();
    }

    public async Task SetShapeAsync(BoardShape shape)
    {
        if (!IsHost) return;
        LobbyConfig.BoardShape = shape;
        await BroadcastLobbyAsync();
        Notify();
    }

    public async Task SyncConfigAsync()
    {
        if (!IsHost) return;
        await BroadcastLobbyAsync();
        Notify();
    }

    public void AddBot()
    {
        if (!IsHost) return;
        var idx = LobbyPlayers.Count;
        var skin = CharacterSkinCatalog.All[idx % CharacterSkinCatalog.All.Count];
        LobbyPlayers.Add(new PlayerSetup
        {
            Id = $"bot_{Guid.NewGuid().ToString("N")[..6]}",
            Name = $"Bot {idx + 1}",
            SkinId = skin.Id,
            ColorHex = CharacterSkinCatalog.GenerateColor(idx),
            IsBot = true,
            BotDifficulty = LobbyConfig.DefaultBotDifficulty
        });
        _ = BroadcastLobbyAsync();
        Notify();
    }

    public async Task SetBotDifficultyAsync(string id, BotDifficulty difficulty)
    {
        if (!IsHost) return;
        var bot = LobbyPlayers.FirstOrDefault(p => p.Id == id && p.IsBot);
        if (bot is null) return;
        bot.BotDifficulty = difficulty;
        await BroadcastLobbyAsync();
        Notify();
    }

    public async Task SetAllBotsDifficultyAsync(BotDifficulty difficulty)
    {
        if (!IsHost) return;
        LobbyConfig.DefaultBotDifficulty = difficulty;
        foreach (var bot in LobbyPlayers.Where(p => p.IsBot))
            bot.BotDifficulty = difficulty;
        await BroadcastLobbyAsync();
        Notify();
    }

    public void RemoveBot(string id)
    {
        if (!IsHost) return;
        LobbyPlayers.RemoveAll(p => p.Id == id && p.IsBot);
        _ = BroadcastLobbyAsync();
        Notify();
    }

    public async Task StartGameAsync()
    {
        if (!IsHost || LobbyPlayers.Count < 2) return;
        await _session.StartNewGameAsync(LobbyPlayers, LobbyConfig);
        await BroadcastStateAsync();
        NavigateToGameRequested?.Invoke();
    }

    [JSInvokable]
    public void OnPeerReady(string code)
    {
        Status = "Phòng đã sẵn sàng — gửi mã phòng cho bạn bè.";
        Error = string.Empty;
        Notify();
    }

    [JSInvokable]
    public async Task OnGuestConnected(string peerId)
    {
        _session.LocalPlayerId = peerId;
        Status = "Đã kết nối tới chủ phòng.";
        Error = string.Empty;
        var payload = JsonSerializer.Serialize(new
        {
            type = "join",
            player = new PlayerSetup
            {
                Id = peerId,
                Name = _session.LocalProfile.Name,
                SkinId = _session.LocalProfile.SkinId,
                ColorHex = _session.LocalProfile.ColorHex
            }
        });
        await _js.InvokeVoidAsync("klinePeer.sendToHost", payload);
        Notify();
    }

    [JSInvokable]
    public async Task OnHostReceiveMessage(string peerId, string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var type = doc.RootElement.GetProperty("type").GetString();
            if (type == "join")
            {
                var p = doc.RootElement.GetProperty("player").Deserialize<PlayerSetup>()!;
                if (_session.State is not null)
                {
                    // Reconnect support: rebind to a disconnected player matching name
                    var dc = _session.State.Players.FirstOrDefault(x =>
                        x.IsDisconnected && !x.IsBot && string.Equals(x.Name, p.Name, StringComparison.OrdinalIgnoreCase));
                    if (dc is not null)
                    {
                        dc.IsDisconnected = false;
                        _peerToPlayerId[peerId] = dc.Id;
                        await SendWelcomeToPeerAsync(peerId, dc.Id);
                        await BroadcastStateAsync();
                    }
                    return;
                }

                p.Id = peerId;
                _peerToPlayerId[peerId] = peerId;
                if (LobbyPlayers.All(x => x.Id != p.Id))
                    LobbyPlayers.Add(p);
                await BroadcastLobbyAsync();
                Notify();
            }
            else if (type == "update_profile")
            {
                var updated = doc.RootElement.GetProperty("player").Deserialize<PlayerSetup>();
                var playerId = _peerToPlayerId.TryGetValue(peerId, out var boundId) ? boundId : peerId;
                var existing = LobbyPlayers.FirstOrDefault(x => x.Id == playerId);
                if (updated is not null && existing is not null)
                {
                    existing.Name = string.IsNullOrWhiteSpace(updated.Name) ? existing.Name : updated.Name.Trim();
                    existing.SkinId = updated.SkinId;
                    existing.ColorHex = updated.ColorHex;
                    await BroadcastLobbyAsync();
                    Notify();
                }
            }
            else if (type == "action" && _session.Engine is not null)
            {
                var action = doc.RootElement.GetProperty("action").Deserialize<OnlineGameAction>();
                if (action is null) return;
                action.ActorPlayerId = _peerToPlayerId.TryGetValue(peerId, out var boundId) ? boundId : peerId;
                if (_session.Engine.ExecuteOnlineAction(action))
                    await _session.AfterMutationAsync();
            }
            else if (type == "chat" && _session.Engine is not null)
            {
                var senderId = _peerToPlayerId.TryGetValue(peerId, out var boundId) ? boundId : peerId;
                var text = doc.RootElement.GetProperty("text").GetString() ?? "";
                var reaction = doc.RootElement.TryGetProperty("reactionId", out var r) ? r.GetString() : null;
                _session.Engine.AddChatMessage(senderId, text, reaction);
                if (!string.IsNullOrEmpty(reaction))
                    _session.TriggerReactionBubble(senderId, reaction);
                await _session.AfterMutationAsync(skipBotRestart: true);
            }
        }
        catch { }
    }

    [JSInvokable]
    public void OnGuestReceiveMessage(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var type = doc.RootElement.GetProperty("type").GetString();
            if (type == "welcome")
            {
                _session.LocalPlayerId = doc.RootElement.GetProperty("playerId").GetString();
                var stateJson = doc.RootElement.GetProperty("stateJson").GetString()!;
                ApplyIncomingState(stateJson);
            }
            else if (type == "lobby")
            {
                LobbyPlayers = doc.RootElement.GetProperty("players").Deserialize<List<PlayerSetup>>() ?? [];
                if (doc.RootElement.TryGetProperty("config", out var cfgEl))
                {
                    var syncedCfg = cfgEl.Deserialize<GameConfig>();
                    if (syncedCfg is not null) LobbyConfig = syncedCfg;
                }
                Notify();
            }
            else if (type == "state")
            {
                var stateJson = doc.RootElement.GetProperty("stateJson").GetString()!;
                ApplyIncomingState(stateJson);
            }
        }
        catch { }
    }

    private void ApplyIncomingState(string stateJson)
    {
        var engine = MonopolyEngine.LoadFromJson(stateJson);
        if (engine is null) return;
        var wasNotInGame = _session.State is null;
        _session.LoadExternalState(engine.State);
        if (wasNotInGame) NavigateToGameRequested?.Invoke();
    }

    [JSInvokable]
    public void OnGuestDisconnected(string peerId)
    {
        var playerId = _peerToPlayerId.TryGetValue(peerId, out var boundId) ? boundId : peerId;
        if (_session.State is null)
        {
            LobbyPlayers.RemoveAll(p => p.Id == playerId);
            _ = BroadcastLobbyAsync();
        }
        else
        {
            var pl = _session.Engine?.GetPlayer(playerId);
            if (pl is not null) pl.IsDisconnected = true;
            _ = BroadcastStateAsync();
        }
        Notify();
    }

    [JSInvokable]
    public void OnPeerError(string message)
    {
        Error = message;
        Notify();
    }

    private async Task BroadcastLobbyAsync()
    {
        var payload = JsonSerializer.Serialize(new { type = "lobby", players = LobbyPlayers, config = LobbyConfig });
        try { await _js.InvokeVoidAsync("klinePeer.broadcast", payload); } catch { }
    }

    private async Task BroadcastStateAsync()
    {
        if (_session.Engine is null) return;
        var payload = JsonSerializer.Serialize(new { type = "state", stateJson = _session.Engine.SerializeState() });
        try { await _js.InvokeVoidAsync("klinePeer.broadcast", payload); } catch { }
    }

    private async Task SendWelcomeToPeerAsync(string peerId, string playerId)
    {
        if (_session.Engine is null) return;
        var payload = JsonSerializer.Serialize(new { type = "welcome", playerId, stateJson = _session.Engine.SerializeState() });
        try { await _js.InvokeVoidAsync("klinePeer.sendToPeer", peerId, payload); } catch { }
    }

    private async Task SendGuestActionAsync(OnlineGameAction action)
    {
        var payload = JsonSerializer.Serialize(new { type = "action", action });
        try { await _js.InvokeVoidAsync("klinePeer.sendToHost", payload); } catch { }
    }

    private void SendGuestChat(string playerId, string text, string? reactionId)
    {
        var payload = JsonSerializer.Serialize(new { type = "chat", playerId, text, reactionId });
        _ = _js.InvokeVoidAsync("klinePeer.sendToHost", payload);
    }

    private static string GenerateCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return "SG" + new string(Enumerable.Range(0, 4).Select(_ => chars[Random.Shared.Next(chars.Length)]).ToArray());
    }

    public async Task RetryConnectionAsync()
    {
        Error = string.Empty;
        ConnectionMode = "connecting";
        Status = "Đang thử kết nối lại...";
        Notify();
        try { await _js.InvokeAsync<bool>("klinePeer.retryLast"); } catch { }
    }

    [JSInvokable]
    public void OnConnectionStateChanged(string status, string mode)
    {
        Status = status;
        ConnectionMode = string.IsNullOrWhiteSpace(mode) ? "connecting" : mode;
        if (ConnectionMode is "direct" or "relay")
            Error = string.Empty;
        Notify();
    }

    [JSInvokable]
    public void OnPeerWarning(string message)
    {
        Status = message;
        ConnectionMode = "connecting";
        Notify();
    }

    private void Notify() => Changed?.Invoke();

    public void Dispose() => LeaveRoom();
}
