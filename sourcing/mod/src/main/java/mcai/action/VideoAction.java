package mcai.action;

import com.google.gson.JsonElement;
import mcai.Action;
import mcai.ActionException;
import mcai.Args;
import mcai.Game;
import mcai.video.VideoRecorder;

import java.nio.file.Path;
import java.util.List;

/**
 * 逐帧录像（做法见 VideoRecorder）：op=start 开录后立刻返回，接着发 press、look、wait、cmd 等动作，op=stop 收尾出 mp4。
 * 要片子里的节奏准，把开录、操作、等待、停录写进同一个 batch（两次命令行调用之间隔着起 Python 的时间，也会录进去）。
 */
public class VideoAction implements Action {
    public String name() {
        return "video";
    }

    public String doc() {
        return "逐帧录像（片子按帧算时间，录得比实时慢也不快放、不丢帧，和 mc-anim 出片一样）："
                + "op=start out=<mp4> 开录后立刻返回，之后的动作照常发，op=stop 压完返回；录的是玩家看到的整个画面（手、HUD、模组覆盖层）和游戏声音。"
                + "quality=share（默认，1080p60 AV1 2750 kbps + AAC 128k，同 mc-anim 分享版）| 4k60（3840×2160 60 帧 x264 CRF 18，同 mc-anim 成片档，特别要求时用）";
    }

    public List<Param> params() {
        return List.of(
                Param.must("op", "start|stop|status", "start 开录、stop 停录出片、status 看录了多少"),
                Param.opt("out", "mp4 路径", "start 用：片子存到哪，相对路径按 mcai 的当前目录算"),
                Param.opt("quality", "share|4k60", "start 用：默认 share（分享版画质）；4k60 只在要求 4K 时用，录和压都慢得多"),
                Param.opt("fps", "帧率", "start 用：默认 60"),
                Param.opt("audio", "0|1", "start 用：默认 1 录游戏声音（不出扬声器）；0 只录画面"),
                Param.opt("volume", "0~1", "start 用：录音时的主音量，默认 1（和设置里的主音量无关，测试实例主音量是 0 也能录）"),
                Param.opt("music", "0|1", "start 用：默认 0 不放背景音乐（随机曲目会盖住要听的音效）"),
                Param.opt("ffmpeg", "路径", "start 用：默认找 MCAI_FFMPEG、PATH、/opt/homebrew/bin"));
    }

    public Where where() {
        return Where.HTTP;
    }

    public JsonElement run(Args args) throws Exception {
        String op = args.str("op");
        switch (op) {
            case "start" -> {
                if (!args.has("out")) throw new ActionException("op=start 要给 out=<mp4 路径>");
                Path out = args.path("out");
                int fps = (int) args.num("fps", 60);
                if (fps < 1 || fps > 240) throw new ActionException("fps 要在 1~240 之间");
                float volume = (float) args.num("volume", 1);
                if (volume < 0 || volume > 1) throw new ActionException("volume 要在 0~1 之间");
                VideoRecorder.Settings st = new VideoRecorder.Settings(out, VideoRecorder.Quality.of(args.str("quality", "share")), fps,
                        args.num("audio", 1) != 0, volume, args.num("music", 0) != 0, VideoRecorder.findFfmpeg(args.has("ffmpeg") ? args.str("ffmpeg") : null));
                return Game.onClient(() -> VideoRecorder.start(st));
            }
            case "stop" -> {
                VideoRecorder.Session s = Game.onClient(VideoRecorder::stopOnClient);
                return s.finish();
            }
            case "status" -> {
                return Game.onClient(VideoRecorder::status);
            }
            default -> throw new ActionException("op 只认 start、stop、status，收到的是 " + op);
        }
    }
}
