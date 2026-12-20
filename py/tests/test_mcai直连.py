"""游戏接口直连、按实例安装和正常退出。用临时实例和假进程验证，不访问玩家目录。
mcai.py 只用标准库、不依赖 anim_py，所以单独测；按路径载入，import 时不碰游戏目录。"""
import http.server
import importlib.util
import json
import socket
import threading
from pathlib import Path
from types import SimpleNamespace

import pytest

_script_path = Path(__file__).resolve().parents[2] / 'sourcing' / 'mcai' / 'mcai.py'


@pytest.fixture
def mcai(monkeypatch):
    monkeypatch.delenv('MCAI_GAME', raising=False)
    spec = importlib.util.spec_from_file_location('mcai_测', _script_path)
    assert spec and spec.loader
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


@pytest.fixture
def game_port():
    class AnswerHandler(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers['Content-Length']))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps({'ok': True, 'path': self.path}).encode())

        def log_message(self, format, *args):  # noqa: A002  照基类的签名
            pass

    s = http.server.HTTPServer(('127.0.0.1', 0), AnswerHandler)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield s.server_port
    s.shutdown()


@pytest.fixture
def bad_proxy(monkeypatch):
    with socket.socket() as k:  # 拿一个没人听的端口当代理
        k.bind(('127.0.0.1', 0))
        port = k.getsockname()[1]
    for k in ['NO_PROXY', 'no_proxy']:
        monkeypatch.delenv(k, raising=False)
    for k in ['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy']:
        monkeypatch.setenv(k, f'http://127.0.0.1:{port}')


def test_direct_game_connect_despite_proxy(mcai, game_port, bad_proxy):
    assert mcai.call('status', port=game_port, timeout=3) == {'ok': True, 'path': '/status'}


@pytest.fixture
def instances(mcai, tmp_path, monkeypatch):
    monkeypatch.setenv('MCAI_GAME', str(tmp_path))
    monkeypatch.setattr(mcai, 'ROOT', tmp_path)
    monkeypatch.setattr(mcai, 'INSTANCES_DIR', tmp_path / '实例')
    for name, version, loader in [('测试', '1.20.1', 'net.minecraftforge'), ('原件', '1.20.1', 'net.minecraftforge'),
                                  ('老版', '1.12.2', 'net.minecraftforge'), ('其他', '1.20.1', 'net.fabricmc.fabric-loader')]:
        root = mcai.INSTANCES_DIR / name
        mods = root / '.minecraft' / 'mods'
        mods.mkdir(parents=True)
        (mods / 'mcai-old.jar').write_bytes(b'old')
        (root / 'mmc-pack.json').write_text(json.dumps({
            'components': [{'uid': 'net.minecraft', 'version': version}, {'uid': loader}],
        }), encoding='utf-8')
    server = tmp_path / '取材服务端' / 'mods'
    server.mkdir(parents=True)
    (server / 'mcai-old.jar').write_bytes(b'server')
    return tmp_path


def test_single_instance_only(mcai, instances, monkeypatch):
    monkeypatch.setattr(mcai, 'MOD_DIR', instances / 'mod')
    jar = mcai.MOD_DIR / 'build' / 'libs' / 'mcai-new.jar'
    jar.parent.mkdir(parents=True)
    jar.write_bytes(b'new')
    monkeypatch.setattr(mcai, 'default_java_home', lambda: '/jdk')
    monkeypatch.setattr(mcai, 'java_major', lambda home: 17)
    monkeypatch.setattr(mcai.subprocess, 'run', lambda *a, **kw: SimpleNamespace(returncode=0))
    monkeypatch.setattr(mcai, 'processes', lambda name: ([], []))
    assert set(mcai.build_targets({})) == {'原件', '测试'}
    mcai.dispatch(['build', 'instance=测试'])
    target = mcai.INSTANCES_DIR / '测试' / '.minecraft' / 'mods'
    assert (target / jar.name).read_bytes() == b'new'
    assert not (target / 'mcai-old.jar').exists()
    assert sorted(f.read_bytes() for f in instances.rglob('mcai-old.jar')) == [b'old'] * 3 + [b'server']


@pytest.mark.parametrize('arg', ['instnce=测试', 'instance=', 'instance=没有', 'instance=老版', 'instance=其他'])
def test_wrong_target_cannot_install_everywhere(mcai, instances, arg):
    with pytest.raises(SystemExit, match='未安装|用法'):
        mcai.dispatch(['build', arg])


def test_failed_copy_keeps_previous_jar(mcai, tmp_path):
    old = tmp_path / 'mcai-old.jar'
    old.write_bytes(b'old')
    with pytest.raises(FileNotFoundError):
        mcai.install_jar(tmp_path / 'missing.jar', tmp_path)
    assert list(tmp_path.iterdir()) == [old]
    assert old.read_bytes() == b'old'


def test_processes_only_count_java_for_the_requested_instance(mcai, monkeypatch):
    monkeypatch.setattr(mcai, 'process_list', lambda: [
        (17, '/Applications/Prism Launcher.app/jdk/bin/java -Djava.library.path=/游戏/实例/测试/natives'),
        (18, '"/Program Files/JDK/bin/javaw.exe" -Djava.library.path=D:/游戏/实例/测试/natives'),
        (19, '/bin/zsh -c grep -q "实例/测试/natives"'),
        (20, '/jdk/bin/java -Djava.library.path=/游戏/实例/测试2/natives'),
        (21, '/app/prismlauncher --launch 测试 --offline'),
    ])
    assert mcai.processes('测试') == ([17, 18], [21])


@pytest.mark.parametrize('arg', ['graceful=0', 'graceful=yes', 'gracefl=1'])
def test_stop_typo_cannot_force_kill(mcai, instances, monkeypatch, arg):
    monkeypatch.setattr(mcai, 'game_stop', lambda **kw: pytest.fail('参数错误时不应进入关停流程'))
    with pytest.raises(SystemExit, match='用法'):
        mcai.dispatch(['game', 'stop', arg])


@pytest.mark.parametrize('ready', [None, {}, {'pid': 19}])
def test_graceful_stop_requires_instance_pid(mcai, monkeypatch, ready):
    monkeypatch.setattr(mcai, 'processes', lambda: ([17], [18]))
    monkeypatch.setattr(mcai, 'try_ready', lambda: ready)
    monkeypatch.setattr(mcai, 'call', lambda *a, **kw: pytest.fail('禁止退出别的实例'))
    monkeypatch.setattr(mcai, 'terminate', lambda pid: pytest.fail('禁止强杀'))
    with pytest.raises(SystemExit, match='未发送退出请求'):
        mcai.game_stop(graceful=True)


def test_graceful_stop_timeout_does_not_kill(mcai, monkeypatch):
    monkeypatch.setattr(mcai, 'processes', lambda: ([17], [18]))
    monkeypatch.setattr(mcai, 'try_ready', lambda: {'pid': 17})
    monkeypatch.setattr(mcai, 'call', lambda name, timeout: {'ok': name == 'quit'})
    monkeypatch.setattr(mcai, 'terminate', lambda pid: pytest.fail('禁止强杀'))
    times = iter([0, 61])
    monkeypatch.setattr(mcai, 'time', SimpleNamespace(time=lambda: next(times)))
    with pytest.raises(SystemExit, match='尚未正常退出'):
        mcai.game_stop(graceful=True)
