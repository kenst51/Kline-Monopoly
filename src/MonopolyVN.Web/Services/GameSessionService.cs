using Microsoft.JSInterop;
using MonopolyVN.Core.AI;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Web.Services;

public sealed class PlayerProfile
{
    public string Name { get; set; } = "Người chơi 1";
    public string SkinId { get; set; } = "tycoon";
    public string ColorHex { get; set; } = "#F5A623";
}

public sealed class ActiveReaction
{
    public string PlayerId { get; set; } = string.Empty;
    public string ReactionId { get; set; } = string.Empty;
    public DateTime ExpiresUtc { get; set; }
}

public sealed class MoneyDeltaFx
{
    public int Amount { get; set; }
    public int Token { get; set; }
    public DateTime ExpiresUtc { get; set; }
}

public sealed class EventBannerFx
{
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public string Kind { get; set; } = "gold"; // gold | green | red | jail | jail-exit
    public int Token { get; set; }
}

public sealed class GameSessionService : IDisposable
{
    private const string SaveKey = "kline_monopoly_save_v1";
    private const string ProfileKey = "kline_monopoly_profile_v1";
    private const string GuideSeenKey = "kline_monopoly_guide_seen_v1";
    private const string QualityKey = "kline_monopoly_quality_v1";
    private const string ReduceMotionKey = "kline_monopoly_reduce_motion_v1";

    private readonly IJSRuntime _js;
    private CancellationTokenSource? _botCts;
    private CancellationTokenSource? _timerCts;
    private CancellationTokenSource? _insuranceCts;
    private string? _lastProcessedEventId;
    private string _pendingDiceMode = "both";
    private bool _processingExternalEvents;
    private int _fxToken;
    private bool _isBotLoopRunning;

    public MonopolyEngine? Engine { get; private set; }
    public GameState? State => Engine?.State;

    public bool IsDarkTheme { get; private set; } = false;
    public bool IsMuted { get; private set; }
    public bool IsMusicOn { get; private set; } = true;
    public double MasterVolume { get; private set; } = 0.90;
    public double MusicVolume { get; private set; } = 0.80;
    public double SfxVolume { get; private set; } = 0.85;
    public bool MasterMuted { get; private set; }
    public bool MusicMuted { get; private set; }
    public bool SfxMuted { get; private set; }
    public bool ReduceMotion { get; private set; }
    public string GraphicsQuality { get; private set; } = "high";
    public double SpeedMultiplier { get; private set; } = 1.0;
    public string SpeedLabel => SpeedMultiplier switch { <= 0.51 => "0.5x", >= 1.9 => "2x", _ => "1x" };
    public int ScaleMs(int baseMs) => Math.Max(60, (int)Math.Round(baseMs / SpeedMultiplier));

    public void CycleSpeed()
    {
        SpeedMultiplier = SpeedMultiplier switch
        {
            <= 0.51 => 1.0,
            < 1.9 => 2.0,
            _ => 0.5
        };
        Notify();
    }
    public bool ShowRulesModal { get; set; }
    public bool ShowWelcomeGuide { get; set; }
    public bool HasSavedGame { get; private set; }
    public bool IsRollingAnim { get; private set; }
    public bool IsRollingDie1 { get; private set; }
    public bool IsRollingDie2 { get; private set; }
    public int DisplayDie1 { get; private set; } = 1;
    public int DisplayDie2 { get; private set; } = 1;
    public int TurnTimeLeft { get; private set; }

    public string? FloatingMoneyText { get; private set; }
    public bool FloatingMoneyPositive { get; private set; }
    public int FloatingMoneyToken { get; private set; }

    // Visual step animation & event FX state
    public bool IsTurnVisualBusy { get; private set; }
    public bool IsCardRevealReady { get; private set; } = true;
    public Dictionary<string, int> VisualPositions { get; } = [];
    public string? SteppingPlayerId { get; private set; }
    public int LastLandedTileIndex { get; private set; } = -1;
    public int LastLandedToken { get; private set; }
    public Dictionary<string, MoneyDeltaFx> PlayerMoneyDeltas { get; } = [];
    public EventBannerFx? ActiveBanner { get; private set; }

    public PlayerProfile LocalProfile { get; private set; } = new();
    public Dictionary<string, ActiveReaction> ActiveReactions { get; } = [];

    // Online P2P hooks
    public bool IsOnlineMode { get; set; }
    public bool IsOnlineHost { get; set; } = true;
    public string? RoomCode { get; set; }
    public string? LocalPlayerId { get; set; }
    public Func<Task>? OnOnlineStateSyncRequested { get; set; }
    public Func<OnlineGameAction, Task>? OnOnlineActionSend { get; set; }
    public Action<string, string, string?>? OnOnlineChatSend { get; set; }

    public event Action? Changed;

    public GameSessionService(IJSRuntime js)
    {
        _js = js;
    }

    public int GetDisplayPosition(PlayerState player)
        => VisualPositions.TryGetValue(player.Id, out var pos) ? pos : player.Position;

    private void SyncAllVisualPositions()
    {
        VisualPositions.Clear();
        if (State is null) return;
        foreach (var p in State.Players)
            VisualPositions[p.Id] = p.Position;
    }

    public async Task InitializeAsync()
    {
        try
        {
            var theme = await _js.InvokeAsync<string>("klineFx.getTheme");
            IsDarkTheme = theme != "light";
            IsMusicOn = await _js.InvokeAsync<bool>("klineFx.isMusicEnabled");

            try
            {
                var audio = await _js.InvokeAsync<AudioSettingsDto?>("klineAudio.getSettings");
                if (audio is not null)
                {
                    MasterVolume = audio.MasterVolume;
                    MusicVolume = audio.MusicVolume;
                    SfxVolume = audio.SfxVolume;
                    MasterMuted = audio.MasterMuted;
                    MusicMuted = audio.MusicMuted;
                    SfxMuted = audio.SfxMuted;
                    IsMuted = SfxMuted || MasterMuted;
                    IsMusicOn = !MusicMuted && !MasterMuted;
                }
            }
            catch { }

            var savedQuality = await _js.InvokeAsync<string?>("klineFx.loadStorage", QualityKey);
            GraphicsQuality = savedQuality == "low" ? "low" : "high";

            var savedMotion = await _js.InvokeAsync<string?>("klineFx.loadStorage", ReduceMotionKey);
            ReduceMotion = savedMotion == "1";
            try { await _js.InvokeVoidAsync("klineEngine3d.setShakeEnabled", !ReduceMotion); } catch { }

            var guideSeen = await _js.InvokeAsync<string?>("klineFx.loadStorage", GuideSeenKey);
            ShowWelcomeGuide = guideSeen != "1";

            var savedProfile = await _js.InvokeAsync<string?>("klineFx.loadStorage", ProfileKey);
            if (!string.IsNullOrWhiteSpace(savedProfile))
            {
                var p = System.Text.Json.JsonSerializer.Deserialize<PlayerProfile>(savedProfile);
                if (p is not null && !string.IsNullOrWhiteSpace(p.Name))
                    LocalProfile = p;
            }

            var saveJson = await _js.InvokeAsync<string?>("klineFx.loadStorage", SaveKey);
            HasSavedGame = !string.IsNullOrWhiteSpace(saveJson);
        }
        catch { }
        Notify();
    }

    public async Task SaveProfileAsync(PlayerProfile profile)
    {
        LocalProfile = profile;
        try
        {
            var json = System.Text.Json.JsonSerializer.Serialize(profile);
            await _js.InvokeVoidAsync("klineFx.saveStorage", ProfileKey, json);
        }
        catch { }
        Notify();
    }

    public async Task DismissWelcomeGuideAsync(bool dontShowAgain)
    {
        ShowWelcomeGuide = false;
        if (dontShowAgain)
        {
            try { await _js.InvokeVoidAsync("klineFx.saveStorage", GuideSeenKey, "1"); } catch { }
        }
        Notify();
    }

    public async Task ToggleThemeAsync()
    {
        IsDarkTheme = !IsDarkTheme;
        var theme = IsDarkTheme ? "dark" : "light";
        try { await _js.InvokeVoidAsync("klineFx.setTheme", theme); } catch { }
        try { await _js.InvokeVoidAsync("klineEngine3d.setTheme", theme); } catch { }
        Notify();
    }

    public async Task ToggleQualityAsync()
    {
        GraphicsQuality = GraphicsQuality == "high" ? "low" : "high";
        try { await _js.InvokeVoidAsync("klineFx.saveStorage", QualityKey, GraphicsQuality); } catch { }
        try { await _js.InvokeVoidAsync("klineEngine3d.setQuality", GraphicsQuality); } catch { }
        Notify();
    }

    public async Task ToggleReduceMotionAsync()
    {
        ReduceMotion = !ReduceMotion;
        try { await _js.InvokeVoidAsync("klineFx.saveStorage", ReduceMotionKey, ReduceMotion ? "1" : "0"); } catch { }
        try { await _js.InvokeVoidAsync("klineEngine3d.setShakeEnabled", !ReduceMotion); } catch { }
        Notify();
    }

    public async Task ToggleMuteAsync()
    {
        SfxMuted = !SfxMuted;
        IsMuted = SfxMuted || MasterMuted;
        await SyncAudioSettingsAsync();
    }

    public async Task ToggleMusicAsync()
    {
        MusicMuted = !MusicMuted;
        IsMusicOn = !MusicMuted && !MasterMuted;
        await SyncAudioSettingsAsync();
    }

    public async Task ToggleMasterMuteAsync()
    {
        MasterMuted = !MasterMuted;
        IsMuted = SfxMuted || MasterMuted;
        IsMusicOn = !MusicMuted && !MasterMuted;
        await SyncAudioSettingsAsync();
    }

    public async Task SetMasterVolumeAsync(double value)
    {
        MasterVolume = Math.Clamp(value, 0, 1);
        if (MasterVolume > 0 && MasterMuted) MasterMuted = false;
        IsMuted = SfxMuted || MasterMuted;
        IsMusicOn = !MusicMuted && !MasterMuted;
        await SyncAudioSettingsAsync();
    }

    public async Task SetMusicVolumeAsync(double value)
    {
        MusicVolume = Math.Clamp(value, 0, 1);
        if (MusicVolume > 0 && MusicMuted) MusicMuted = false;
        IsMusicOn = !MusicMuted && !MasterMuted;
        await SyncAudioSettingsAsync();
    }

    public async Task SetSfxVolumeAsync(double value)
    {
        SfxVolume = Math.Clamp(value, 0, 1);
        if (SfxVolume > 0 && SfxMuted) SfxMuted = false;
        IsMuted = SfxMuted || MasterMuted;
        await SyncAudioSettingsAsync();
    }

    private async Task SyncAudioSettingsAsync()
    {
        try
        {
            await _js.InvokeVoidAsync("klineAudio.setSettings", new
            {
                masterVolume = MasterVolume,
                musicVolume = MusicVolume,
                sfxVolume = SfxVolume,
                masterMuted = MasterMuted,
                musicMuted = MusicMuted,
                sfxMuted = SfxMuted
            });
        }
        catch { }
        Notify();
    }

    private sealed class AudioSettingsDto
    {
        public double MasterVolume { get; set; } = 0.85;
        public double MusicVolume { get; set; } = 0.65;
        public double SfxVolume { get; set; } = 0.85;
        public bool MasterMuted { get; set; }
        public bool MusicMuted { get; set; }
        public bool SfxMuted { get; set; }
    }

    // Starting a room must not reuse a previously played offline/online match.
    // The saved game in storage is retained so it can still be resumed separately.
    public void PrepareForOnlineRoom()
    {
        StopLoops();
        Engine = null;
        _lastProcessedEventId = null;
        LastLandedTileIndex = -1;
        IsTurnVisualBusy = false;
        IsCardRevealReady = true;
        TurnTimeLeft = 0;
        VisualPositions.Clear();
        PlayerMoneyDeltas.Clear();
        ActiveReactions.Clear();
        ActiveBanner = null;
        Notify();
    }

    public async Task StartNewGameAsync(List<PlayerSetup> players, GameConfig config)
    {
        StopLoops();
        Engine = MonopolyEngine.StartNewGame(players, config);
        _lastProcessedEventId = null;
        LastLandedTileIndex = -1;
        PlayerMoneyDeltas.Clear();
        ActiveBanner = null;
        SyncAllVisualPositions();
        DisplayDie1 = State?.Die1 ?? 1;
        DisplayDie2 = State?.Die2 ?? 1;
        if (!IsOnlineMode) LocalPlayerId = null;
        await SaveCurrentGameAsync();
        await ProcessNewEventsAsync(animateSteps: false);
        RestartTurnTimer();
        EnsureBotLoop();
        EnsureInsuranceLoop();
        Notify();
    }

    public void LoadExternalState(GameState state)
    {
        var isSameMatch = Engine is not null
            && Engine.State.Players.Count == state.Players.Count
            && Engine.State.Tiles.Count == state.Tiles.Count;

        Engine = new MonopolyEngine(state, state.RngSeed);
        if (!isSameMatch)
        {
            _lastProcessedEventId = state.Events.LastOrDefault()?.Id;
            DisplayDie1 = state.Die1;
            DisplayDie2 = state.Die2;
            SyncAllVisualPositions();
            Notify();
            return;
        }

        Notify();
        if (!_processingExternalEvents)
            _ = ProcessExternalEventsAsync();
    }

    private async Task ProcessExternalEventsAsync()
    {
        _processingExternalEvents = true;
        try
        {
            await ProcessNewEventsAsync(animateSteps: true);
            if (State is not null)
            {
                DisplayDie1 = State.Die1;
                DisplayDie2 = State.Die2;
            }
        }
        finally
        {
            _processingExternalEvents = false;
            Notify();
        }
    }

    public async Task<bool> SaveCurrentGameAsync()
    {
        if (Engine is null) return false;
        try
        {
            var json = Engine.SerializeState();
            var ok = await _js.InvokeAsync<bool>("klineFx.saveStorage", SaveKey, json);
            HasSavedGame = ok;
            return ok;
        }
        catch { return false; }
    }

    public async Task<bool> LoadSavedGameAsync()
    {
        try
        {
            var json = await _js.InvokeAsync<string?>("klineFx.loadStorage", SaveKey);
            if (string.IsNullOrWhiteSpace(json)) return false;
            var loaded = MonopolyEngine.LoadFromJson(json);
            if (loaded is null) return false;
            StopLoops();
            Engine = loaded;
            _lastProcessedEventId = loaded.State.Events.LastOrDefault()?.Id;
            IsTurnVisualBusy = false;
            IsCardRevealReady = true;
            SyncAllVisualPositions();
            PlayerMoneyDeltas.Clear();
            ActiveBanner = null;
            IsOnlineMode = false;
            LocalPlayerId = null;
            RestartTurnTimer();
            EnsureBotLoop();
            EnsureInsuranceLoop();
            Notify();
            return true;
        }
        catch { return false; }
    }

    public async Task PlayActionAsync(Func<Task> action)
    {
        if (Engine is null) return;
        await action();
        await AfterMutationAsync();
    }

    public async Task DispatchActionAsync(OnlineGameAction action)
    {
        if (Engine is null || State is null) return;
        if (string.IsNullOrWhiteSpace(action.ActorPlayerId))
            action.ActorPlayerId = LocalPlayerId ?? State.CurrentPlayer.Id;

        if (IsOnlineMode && !IsOnlineHost)
        {
            if (OnOnlineActionSend is not null)
                await OnOnlineActionSend(action);
            return;
        }

        if (Engine.ExecuteOnlineAction(action))
            await AfterMutationAsync();
    }

    private async Task AnimateDiceRollAsync(bool roll1, bool roll2, int baseMs)
    {
        IsRollingAnim = true;
        IsRollingDie1 = roll1;
        IsRollingDie2 = roll2;
        await PlaySfxAsync("roll");

        const int ticks = 6;
        var stepMs = Math.Max(40, ScaleMs(baseMs) / ticks);
        for (var i = 0; i < ticks; i++)
        {
            if (roll1) DisplayDie1 = Random.Shared.Next(1, 7);
            if (roll2) DisplayDie2 = Random.Shared.Next(1, 7);
            Notify();
            await Task.Delay(stepMs);
        }

        IsRollingAnim = false;
        IsRollingDie1 = false;
        IsRollingDie2 = false;
    }

    public async Task RollBothWithAnimAsync()
    {
        if (IsRollingAnim || IsTurnVisualBusy) return;
        if (Engine is null || (State?.Phase != TurnPhase.WaitingForRoll && !Engine.CanTakeBonusDoubleRoll)) return;
        if (IsOnlineMode && !IsOnlineHost)
        {
            await DispatchActionAsync(new OnlineGameAction { Type = OnlineActionType.RollBoth, ActorPlayerId = LocalPlayerId ?? State!.CurrentPlayer.Id });
            return;
        }
        _pendingDiceMode = "both";
        Engine.RollBothDice();
        DisplayDie1 = State!.Die1;
        DisplayDie2 = State.Die2;
        await AfterMutationAsync();
    }

    public async Task RollFirstWithAnimAsync()
    {
        if (IsRollingAnim || IsTurnVisualBusy) return;
        if (Engine is null || (State?.Phase != TurnPhase.WaitingForRoll && !Engine.CanTakeBonusDoubleRoll)) return;
        if (IsOnlineMode && !IsOnlineHost)
        {
            await DispatchActionAsync(new OnlineGameAction { Type = OnlineActionType.RollFirst, ActorPlayerId = LocalPlayerId ?? State!.CurrentPlayer.Id });
            return;
        }
        await AnimateDiceRollAsync(true, false, 420);
        Engine.RollFirstDie();
        DisplayDie1 = State!.Die1;
        try { await _js.InvokeVoidAsync("klineEngine3d.playDiceRoll", DisplayDie1, DisplayDie2, "first"); } catch { }
        await AfterMutationAsync();
    }

    public async Task RollSecondWithAnimAsync()
    {
        if (IsRollingAnim || IsTurnVisualBusy) return;
        if (Engine is null || State?.Phase != TurnPhase.WaitingForSecondDie) return;
        if (IsOnlineMode && !IsOnlineHost)
        {
            await DispatchActionAsync(new OnlineGameAction { Type = OnlineActionType.RollSecond, ActorPlayerId = LocalPlayerId ?? State!.CurrentPlayer.Id });
            return;
        }
        _pendingDiceMode = "second";
        Engine.RollSecondDie();
        DisplayDie1 = State!.Die1;
        DisplayDie2 = State.Die2;
        await AfterMutationAsync();
    }

    public async Task SendChatAsync(string text, string? reactionId = null)
    {
        if (Engine is null) return;
        var senderId = LocalPlayerId ?? State!.CurrentPlayer.Id;
        if (IsOnlineMode && !IsOnlineHost && OnOnlineChatSend is not null)
        {
            OnOnlineChatSend(senderId, text, reactionId);
            return;
        }
        Engine.AddChatMessage(senderId, text, reactionId);
        if (!string.IsNullOrWhiteSpace(reactionId))
            TriggerReactionBubble(senderId, reactionId);
        await PlaySfxAsync("chat");
        await AfterMutationAsync(skipBotRestart: true);
    }

    public void TriggerReactionBubble(string playerId, string reactionId)
    {
        ActiveReactions[playerId] = new ActiveReaction
        {
            PlayerId = playerId,
            ReactionId = reactionId,
            ExpiresUtc = DateTime.UtcNow.AddSeconds(3)
        };
        Notify();
        _ = ClearReactionLaterAsync(playerId);
    }

    private async Task ClearReactionLaterAsync(string playerId)
    {
        await Task.Delay(3100);
        if (ActiveReactions.TryGetValue(playerId, out var r) && DateTime.UtcNow >= r.ExpiresUtc)
        {
            ActiveReactions.Remove(playerId);
            Notify();
        }
    }

    public async Task AfterMutationAsync(bool skipBotRestart = false)
    {
        await ProcessNewEventsAsync(animateSteps: true);
        await SaveCurrentGameAsync();
        if (IsOnlineMode && IsOnlineHost && OnOnlineStateSyncRequested is not null)
            await OnOnlineStateSyncRequested();
        if (!skipBotRestart)
        {
            RestartTurnTimer();
            EnsureBotLoop();
        }
        Notify();
    }

    private async Task ProcessNewEventsAsync(bool animateSteps)
    {
        if (State is null) return;
        var events = State.Events;
        var startIndex = 0;
        if (!string.IsNullOrEmpty(_lastProcessedEventId))
        {
            for (var j = events.Count - 1; j >= 0; j--)
            {
                if (events[j].Id == _lastProcessedEventId)
                {
                    startIndex = j + 1;
                    break;
                }
            }
        }

        var hasVisualSequence = false;
        for (var k = startIndex; k < events.Count; k++)
        {
            if (events[k].Type == GameEventType.DiceRolled
                || events[k].Type == GameEventType.PlayerMoved
                || events[k].Type == GameEventType.CardDrawn)
            {
                hasVisualSequence = true;
                break;
            }
        }
        if (animateSteps && hasVisualSequence)
        {
            IsTurnVisualBusy = true;
            IsCardRevealReady = false;
            Notify();
        }

        for (var i = startIndex; i < events.Count; i++)
        {
            var ev = events[i];
            switch (ev.Type)
            {
                case GameEventType.DiceRolled:
                    {
                        var mode = _pendingDiceMode;
                        _pendingDiceMode = "both";
                        DisplayDie1 = State.Die1;
                        DisplayDie2 = State.Die2;
                        if (animateSteps)
                        {
                            IsRollingAnim = true;
                            IsRollingDie1 = mode != "second";
                            IsRollingDie2 = true;
                            Notify();
                            await PlaySfxAsync("roll");
                            try { await _js.InvokeVoidAsync("klineEngine3d.playDiceRoll", State.Die1, State.Die2, mode); } catch { }
                            await Task.Delay(ScaleMs(mode == "second" ? 720 : 880));
                            IsRollingAnim = false;
                            IsRollingDie1 = false;
                            IsRollingDie2 = false;
                            Notify();
                        }
                        if (State.RolledDouble)
                            ShowBanner("Đổ đôi", ev.Message, "gold");
                        break;
                    }

                case GameEventType.PlayerMoved:
                    if (animateSteps && ev.PlayerId is not null && ev.TileIndex.HasValue)
                        await AnimatePlayerStepAsync(ev.PlayerId, ev.TileIndex.Value);
                    else if (ev.PlayerId is not null && ev.TileIndex.HasValue)
                        VisualPositions[ev.PlayerId] = ev.TileIndex.Value;
                    break;

                case GameEventType.MoneyChanged:
                    if (ev.Amount != 0)
                    {
                        ShowFloatingMoney(ev.Amount);
                        if (ev.PlayerId is not null) ShowPlayerDelta(ev.PlayerId, ev.Amount);
                    }
                    await PlaySfxAsync(ev.Amount >= 0 ? "coin" : "pay");
                    if (ev.PlayerId is not null && IsTrueIncomeMoneyChanged(ev))
                        await TryTriggerVipJutsuAsync(ev.PlayerId, "income");
                    if (ev.Amount <= -1000) await ShakeAsync();
                    if (ev.TileIndex == State.GoIndex && ev.Amount > 0)
                        ShowBanner("Qua Xuất Phát", $"+{ev.Amount:N0}K", "green");
                    else if (ev.Amount > 0 && ev.Message.Contains("lãi tiết kiệm"))
                    {
                        if (animateSteps) await Task.Delay(ScaleMs(650));
                        ShowBanner("Lãi tiết kiệm", $"+{ev.Amount:N0}K cộng vào sổ gửi", "green");
                    }
                    break;

                case GameEventType.MoneyTransfer:
                    if (ev.Amount > 0)
                    {
                        if (ev.PlayerId is not null) ShowPlayerDelta(ev.PlayerId, -ev.Amount);
                        if (ev.TargetPlayerId is not null) ShowPlayerDelta(ev.TargetPlayerId, ev.Amount);
                        if (ev.PlayerId is not null && ev.TargetPlayerId is not null)
                        {
                            try { await _js.InvokeVoidAsync("klineEngine3d.playMoneyTransferFx", ev.PlayerId, ev.TargetPlayerId, ev.Amount); } catch { }
                        }
                        ShowFloatingMoney(-ev.Amount);
                    }
                    if (ev.Amount >= 1000) await ShakeAsync();
                    await PlaySfxAsync("coin");
                    if (ev.TargetPlayerId is not null && IsTrueIncomeTransfer(ev))
                        await TryTriggerVipJutsuAsync(ev.TargetPlayerId, "income");
                    break;

                case GameEventType.PropertyBought:
                    if (ev.PlayerId is not null && ev.Amount != 0) ShowPlayerDelta(ev.PlayerId, ev.Amount);
                    if (ev.TileIndex.HasValue) { LastLandedTileIndex = ev.TileIndex.Value; LastLandedToken++; }
                    await PlaySfxAsync("coin");
                    break;

                case GameEventType.HouseBuilt:
                    if (ev.PlayerId is not null && ev.Amount != 0) ShowPlayerDelta(ev.PlayerId, ev.Amount);
                    if (ev.TileIndex.HasValue)
                    {
                        LastLandedTileIndex = ev.TileIndex.Value;
                        LastLandedToken++;
                        try { await _js.InvokeVoidAsync("klineEngine3d.triggerBuildFx", ev.TileIndex.Value, "#FFB800"); } catch { }
                        if (State.Properties.TryGetValue(ev.TileIndex.Value, out var builtProp) && builtProp.Houses >= 5)
                        {
                            try { await _js.InvokeVoidAsync("klineEngine3d.playConfettiFx", ev.TileIndex.Value); } catch { }
                        }
                    }
                    await PlaySfxAsync("build");
                    ShowBanner("Xây dựng", ev.Message, "green");
                    break;

                case GameEventType.HouseSold:
                case GameEventType.Mortgaged:
                    if (ev.PlayerId is not null && ev.Amount != 0) ShowPlayerDelta(ev.PlayerId, ev.Amount);
                    await PlaySfxAsync("coin");
                    break;

                case GameEventType.AuctionEnded:
                    if (ev.PlayerId is not null && ev.Amount != 0) ShowPlayerDelta(ev.PlayerId, ev.Amount);
                    ShowBanner("Kết thúc đấu giá", ev.Message, "gold");
                    await PlaySfxAsync("coin");
                    break;

                case GameEventType.CardDrawn:
                    if (animateSteps)
                    {
                        var deckKind = State.DrawnCard?.Deck == CardDeckType.CommunityChest ? "community" : "chance";
                        if (ev.PlayerId is not null)
                        {
                            var triggerKind = deckKind == "community" ? "community_tile" : "chance_tile";
                            await TryTriggerVipJutsuAsync(ev.PlayerId, triggerKind);
                        }
                        await Task.Delay(ScaleMs(340));
                        try { await _js.InvokeVoidAsync("klineEngine3d.playCardDrawFx", deckKind); } catch { }
                        await PlaySfxAsync("card");
                        await Task.Delay(ScaleMs(580));
                        IsCardRevealReady = true;
                        Notify();
                    }
                    else
                    {
                        IsCardRevealReady = true;
                        await PlaySfxAsync("card");
                    }
                    break;

                case GameEventType.JailEntered:
                    if (ev.PlayerId is not null) VisualPositions[ev.PlayerId] = State.JailIndex;
                    LastLandedTileIndex = State.JailIndex;
                    LastLandedToken++;
                    ShowBanner("Vào Trại Giam", ev.Message, "jail");
                    await PlaySfxAsync("jail");
                    await ShakeAsync();
                    break;

                case GameEventType.JailExited:
                    ShowBanner("Ra khỏi Trại Giam", ev.Message, "jail-exit");
                    await PlaySfxAsync("coin");
                    break;

                case GameEventType.JailAmnesty:
                    ShowBanner("Ân xá lượt 5", ev.Message, "jail-exit");
                    await PlaySfxAsync("win");
                    await ConfettiAsync();
                    break;

                case GameEventType.DebtWarning:
                    ShowBanner("Cảnh báo nợ", ev.Message, "red");
                    await PlaySfxAsync("pay");
                    break;

                case GameEventType.Bankrupt:
                    ShowBanner("Rời cuộc chơi", ev.Message, "red");
                    await PlaySfxAsync("jail");
                    await ShakeAsync();
                    break;

                case GameEventType.MonopolyCompleted:
                    ShowBanner("Đủ trọn bộ màu", ev.Message, "gold");
                    await PlaySfxAsync("win");
                    await ConfettiAsync();
                    break;

                case GameEventType.GameOver:
                    ShowBanner("Kết thúc ván đấu", ev.Message, "gold");
                    await PlaySfxAsync("win");
                    try { await _js.InvokeVoidAsync("klineEngine3d.playConfettiFx", -1); } catch { }
                    await ConfettiAsync();
                    break;
            }
        }
        _lastProcessedEventId = events.LastOrDefault()?.Id;
        foreach (var p in State.Players)
            VisualPositions[p.Id] = p.Position;
        IsTurnVisualBusy = false;
        if (State.Phase == TurnPhase.AwaitingCardAck)
            IsCardRevealReady = true;
    }

    private async Task AnimatePlayerStepAsync(string playerId, int targetIndex)
    {
        if (State is null) return;
        var count = State.Tiles.Count;
        var from = VisualPositions.TryGetValue(playerId, out var cur) ? cur : targetIndex;
        if (from == targetIndex)
        {
            LastLandedTileIndex = targetIndex;
            LastLandedToken++;
            return;
        }

        // Compute forward step distance; if jump > 12 (e.g. teleport/card), animate smoothly with shorter stride
        var forwardDist = (targetIndex - from + count) % count;
        var backwardDist = (from - targetIndex + count) % count;
        var stepDir = forwardDist <= backwardDist || forwardDist <= 14 ? 1 : -1;
        var totalSteps = stepDir == 1 ? forwardDist : backwardDist;
        var delayMs = ScaleMs(260);

        SteppingPlayerId = playerId;
        var stepSfx = GetVipStepSfx(playerId);
        var maxAnimatedSteps = Math.Min(totalSteps, 16);
        for (var s = 1; s <= maxAnimatedSteps; s++)
        {
            var nextPos = (s == maxAnimatedSteps)
                ? targetIndex
                : (from + stepDir * s + count) % count;
            VisualPositions[playerId] = nextPos;
            try { await _js.InvokeVoidAsync("klineEngine3d.hopToken", playerId, nextPos, true); } catch { }
            await PlaySfxAsync(stepSfx);
            Notify();
            await Task.Delay(delayMs);
        }

        SteppingPlayerId = null;
        VisualPositions[playerId] = targetIndex;
        LastLandedTileIndex = targetIndex;
        LastLandedToken++;
        Notify();
    }

    private void ShowFloatingMoney(int amount)
    {
        FloatingMoneyPositive = amount >= 0;
        FloatingMoneyText = amount >= 0 ? $"+{amount:N0}K" : $"{amount:N0}K";
        FloatingMoneyToken++;
    }

    private void ShowPlayerDelta(string playerId, int amount)
    {
        var token = ++_fxToken;
        PlayerMoneyDeltas[playerId] = new MoneyDeltaFx
        {
            Amount = amount,
            Token = token,
            ExpiresUtc = DateTime.UtcNow.AddMilliseconds(1800)
        };
        _ = ClearDeltaLaterAsync(playerId, token);
    }

    private async Task ClearDeltaLaterAsync(string playerId, int token)
    {
        await Task.Delay(ScaleMs(2100));
        if (PlayerMoneyDeltas.TryGetValue(playerId, out var d) && d.Token == token)
        {
            PlayerMoneyDeltas.Remove(playerId);
            Notify();
        }
    }

    private void ShowBanner(string title, string subtitle, string kind)
    {
        var token = ++_fxToken;
        ActiveBanner = new EventBannerFx
        {
            Title = title,
            Subtitle = subtitle,
            Kind = kind,
            Token = token
        };
        Notify();
        _ = ClearBannerLaterAsync(token);
    }

    private async Task ClearBannerLaterAsync(int token)
    {
        await Task.Delay(ScaleMs(2050));
        if (ActiveBanner?.Token == token)
        {
            ActiveBanner = null;
            Notify();
        }
    }

    private void EnsureBotLoop()
    {
        if (Engine is null || (IsOnlineMode && !IsOnlineHost)) return;
        if (_isBotLoopRunning || !BotAiPlayer.ShouldActNow(Engine.State)) return;

        _botCts?.Cancel();
        _botCts = new CancellationTokenSource();
        _ = RunBotLoopAsync(_botCts.Token);
    }

    private async Task RunBotLoopAsync(CancellationToken token)
    {
        _isBotLoopRunning = true;
        try
        {
            while (!token.IsCancellationRequested && Engine is not null && BotAiPlayer.ShouldActNow(Engine.State))
            {
                var delay = Engine.State.Phase switch
                {
                    TurnPhase.InAuction => ScaleMs(600),
                    TurnPhase.AwaitingCardAck => ScaleMs(3200),
                    _ => ScaleMs(1150)
                };
                await Task.Delay(delay, token);
                if (token.IsCancellationRequested || Engine is null || !BotAiPlayer.ShouldActNow(Engine.State)) break;

                BotAiPlayer.PerformStep(Engine);
                DisplayDie1 = Engine.State.Die1;
                DisplayDie2 = Engine.State.Die2;
                await ProcessNewEventsAsync(animateSteps: true);
                if (IsOnlineMode && IsOnlineHost && OnOnlineStateSyncRequested is not null)
                    await OnOnlineStateSyncRequested();
                Notify();
            }
        }
        catch (OperationCanceledException) { }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[KlineMonopoly] Bot loop error: {ex.Message}");
        }
        finally
        {
            _isBotLoopRunning = false;
            await SaveCurrentGameAsync();
            if (!token.IsCancellationRequested)
                RestartTurnTimer();
        }
    }

    public async Task SkipBotCardWaitAsync()
    {
        if (Engine is null || State is null || State.Phase != TurnPhase.AwaitingCardAck || !State.CurrentPlayer.IsBot) return;
        if (IsOnlineMode && !IsOnlineHost) return;
        _botCts?.Cancel();
        _isBotLoopRunning = false;
        Engine.AcknowledgeDrawnCard();
        await AfterMutationAsync();
    }

    private void RestartTurnTimer()
    {
        _timerCts?.Cancel();
        if (Engine is null || State is null || State.Phase == TurnPhase.GameOver) return;
        if (State.Config.TurnTimerSeconds <= 0) { TurnTimeLeft = 0; return; }
        if (IsOnlineMode && !IsOnlineHost) return;
        if (State.CurrentPlayer.IsBot) { TurnTimeLeft = 0; return; }

        TurnTimeLeft = State.Config.TurnTimerSeconds;
        _timerCts = new CancellationTokenSource();
        _ = RunTurnTimerAsync(_timerCts.Token);
    }

    private async Task RunTurnTimerAsync(CancellationToken token)
    {
        try
        {
            while (!token.IsCancellationRequested && TurnTimeLeft > 0)
            {
                await Task.Delay(1000, token);
                if (token.IsCancellationRequested || Engine is null) return;
                TurnTimeLeft--;
                Notify();
            }
            if (!token.IsCancellationRequested && Engine is not null && State is not null && !State.CurrentPlayer.IsBot)
            {
                if (State.Phase == TurnPhase.WaitingForRoll) Engine.RollBothDice();
                else if (State.Phase == TurnPhase.WaitingForSecondDie) Engine.RollSecondDie();
                else if (State.Phase == TurnPhase.AwaitingBuyDecision) Engine.DeclinePendingProperty();
                else if (State.Phase == TurnPhase.AwaitingCardAck) Engine.AcknowledgeDrawnCard();
                else if (State.Phase == TurnPhase.TurnEndReady) Engine.EndTurn();
                await AfterMutationAsync();
            }
        }
        catch (OperationCanceledException) { }
        catch { }
    }

    public static bool IsTrueIncomeMoneyChanged(GameEvent ev)
    {
        if (ev.Amount <= 0 || string.IsNullOrEmpty(ev.Message)) return false;
        var m = ev.Message;
        return !m.Contains("vay Ngân hàng", StringComparison.OrdinalIgnoreCase)
            && !m.Contains("rút tiết kiệm", StringComparison.OrdinalIgnoreCase)
            && !m.Contains("bán Thẻ Ra Tù", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsTrueIncomeTransfer(GameEvent ev)
    {
        if (ev.Amount <= 0 || string.IsNullOrEmpty(ev.TargetPlayerId)) return false;
        var m = ev.Message ?? string.Empty;
        var isLoanPrincipal = m.Contains("trả gốc vay", StringComparison.OrdinalIgnoreCase)
            || (m.Contains(" vay ", StringComparison.OrdinalIgnoreCase) && !m.Contains("lãi vay", StringComparison.OrdinalIgnoreCase));
        return !isLoanPrincipal;
    }

    private string GetVipStepSfx(string playerId)
    {
        var skin = State?.Players.FirstOrDefault(p => p.Id == playerId)?.SkinId?.ToLowerInvariant();
        return skin switch
        {
            "naruto" or "sasuke" => "jutsu_ninja_step",
            "itachi" => "jutsu_crow",
            "minato" => "jutsu_raijin",
            "goku" or "vegeta" or "gohan" or "trunks" => "saiyan_fly",
            _ => "step"
        };
    }

    private async Task TryTriggerVipJutsuAsync(string playerId, string triggerType)
    {
        var skin = State?.Players.FirstOrDefault(p => p.Id == playerId)?.SkinId?.ToLowerInvariant();
        if (!CharacterSkinCatalog.IsVipSkin(skin)) return;

        var isCard = triggerType is "card_tile" or "community_tile" or "chance_tile";
        var sfx = (triggerType, skin) switch
        {
            ("income", "naruto") => "jutsu_clone",
            ("income", "sasuke" or "itachi") => "jutsu_fireball",
            ("income", "minato") => "jutsu_toad",
            (_, "naruto" or "minato") when isCard => "jutsu_rasengan",
            (_, "sasuke") when isCard => "jutsu_chidori",
            (_, "itachi") when isCard => "jutsu_sharingan",
            ("income", "goku" or "vegeta" or "gohan" or "trunks") => "saiyan_beam",
            ("community_tile", "goku") => "saiyan_genkidama",
            ("chance_tile", "goku") => "saiyan_dragon_fist",
            ("community_tile", "vegeta") => "saiyan_explosion",
            ("chance_tile", "vegeta") => "saiyan_beam",
            ("community_tile", "gohan") => "saiyan_beam",
            ("chance_tile", "gohan") => "saiyan_makankosappo",
            ("community_tile", "trunks") => "saiyan_sword",
            ("chance_tile", "trunks") => "saiyan_beam",
            _ => null
        };

        try { await _js.InvokeVoidAsync("klineEngine3d.playVipJutsu", playerId, triggerType); } catch { }
        if (sfx is not null) await PlaySfxAsync(sfx);
    }

    public async Task PlaySfxAsync(string name)
    {
        if (IsMuted) return;
        try { await _js.InvokeVoidAsync("klineFx.playSfx", name); } catch { }
    }

    private async Task ShakeAsync()
    {
        if (ReduceMotion) return;
        try { await _js.InvokeVoidAsync("klineFx.shakeScreen"); } catch { }
    }

    private async Task ConfettiAsync()
    {
        try { await _js.InvokeVoidAsync("klineFx.burstConfetti"); } catch { }
    }

    private void EnsureInsuranceLoop()
    {
        if (_insuranceCts is not null && !_insuranceCts.IsCancellationRequested) return;
        if (Engine is null || State is null || State.Phase == TurnPhase.GameOver) return;
        if (IsOnlineMode && !IsOnlineHost) return;
        _insuranceCts = new CancellationTokenSource();
        _ = RunInsuranceLoopAsync(_insuranceCts.Token);
    }

    private async Task RunInsuranceLoopAsync(CancellationToken token)
    {
        try
        {
            while (!token.IsCancellationRequested && Engine is not null && State is not null && State.Phase != TurnPhase.GameOver)
            {
                await Task.Delay(1000, token);
                if (token.IsCancellationRequested || Engine is null) return;
                var prevEv = State.ActiveMarketEvent?.Title;
                var insChanged = Engine.TickLandInsurance(1);
                var mktChanged = Engine.TickMarketEvents(1);
                if (State.ActiveMarketEvent is { } newEv && newEv.Title != prevEv)
                {
                    ShowBanner($"Thị trường · {newEv.RarityLabel}", $"{newEv.Title}: {newEv.Description}", "gold");
                    await PlaySfxAsync("card");
                    if (IsOnlineMode && IsOnlineHost && OnOnlineStateSyncRequested is not null)
                        await OnOnlineStateSyncRequested();
                }
                if (insChanged || mktChanged)
                    Notify();
            }
        }
        catch (OperationCanceledException) { }
        catch { }
    }

    public void StopLoops()
    {
        _botCts?.Cancel();
        _timerCts?.Cancel();
        _insuranceCts?.Cancel();
        _isBotLoopRunning = false;
    }

    public void Notify() => Changed?.Invoke();

    public void Dispose() => StopLoops();
}
