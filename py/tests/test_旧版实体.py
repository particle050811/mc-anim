"""自制的 1.12 风格部件。样例方法都是空桩，导入器应只读构造语义，不运行用户的 JAR。"""
from __future__ import annotations

import os
import runpy
import shutil
import subprocess
import zipfile
from pathlib import Path

import pytest

source = """
class ModelBase {
  int field_78090_t, field_78089_u;
  void setRotateAngle(ModelRenderer m, float x, float y, float z) {}
}
class ModelRenderer {
  boolean field_78809_i;
  float rotateAngleY;
  ModelRenderer(ModelBase b, int u, int v) {}
  void func_78790_a(float x,float y,float z,int i,int j,int k,float d) {}
  void func_78793_a(float x,float y,float z) {}
  void func_78792_a(ModelRenderer p) {}
  ModelRenderer setTextureOffset(int u, int v) { return this; }
  ModelRenderer addBox(float x,float y,float z,int i,int j,int k) { return this; }
}
public class Lantern extends ModelBase {
  ModelRenderer foot, cap;
  static { if (System.nanoTime() != 0L) throw new Error("must not run"); }
  public Lantern() {
    field_78090_t = 96;
    field_78089_u = 64;
    cap = new ModelRenderer(this, 33, 19);
    cap.field_78809_i = true;
    cap.func_78793_a(-1.25F, -5.F, 2.F);
    cap.func_78790_a(1, 2, 3, 5, 9, 8, .25F);
    setRotateAngle(cap, -.25F, .125F, 1.5F);
    cap.field_78809_i = false;
    cap.setTextureOffset(7, 8).addBox(-2, -1, 0, 5, 5, 0);
    foot = new ModelRenderer(this, 0, 0);
    foot.rotateAngleY = .5F;
    foot.addBox(1,1,1,2,3,4);
    foot.func_78792_a(cap);
  }
}
"""


@pytest.fixture
def old_model(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    javac, javap = shutil.which('javac'), shutil.which('javap')
    if not javac or not javap:
        pytest.skip("此项需要 JDK")
    monkeypatch.delenv("ANIM_JAVA_HOME", raising=False)
    tool = Path(__file__).resolve().parents[2] / 'sourcing' / 'extract' / '导出实体模型.py'
    export = runpy.run_path(os.fspath(tool))['export']

    def read(code: str):
        src = tmp_path / 'Lantern.java'
        src.write_text(code, encoding='utf8')
        subprocess.run([javac, '-encoding', 'UTF-8', str(src)], check=True, cwd=tmp_path)
        jar = tmp_path / 'sample.jar'
        with zipfile.ZipFile(jar, 'w') as archive:
            for file in tmp_path.glob('*.class'):
                archive.write(file, file.name)
        return export(str(jar), 'Lantern', 'ModelRenderer')

    return read


def test_renderer_hierarchy(old_model):
    data = old_model(source)
    assert data['texSize'] == [96, 64]
    [foot] = data['root']['children']
    assert foot['name'] == 'foot' and foot['pose']['rot'] == [0, .5, 0]
    [cap] = foot['children']
    assert cap['name'] == 'cap'
    assert cap['pose'] == {'offset': [-1.25, -5., 2.], 'rot': [-.25, .125, 1.5]}
    a, b = cap['cubes']
    assert a == {'uv': [33, 19], 'mirror': True, 'grow': [.25]*3, 'size': [5, 9, 8], 'from': [1, 2, 3]}
    assert b == {'uv': [7, 8], 'mirror': False, 'grow': [0.]*3, 'size': [5, 5, 0], 'from': [-2, -1, 0]}


def test_bad_attachment_is_not_a_partial_model(old_model):
    with pytest.raises(ValueError, match='形成环'):
        old_model(source.replace('foot.func_78792_a(cap);', 'foot.func_78792_a(cap); cap.func_78792_a(foot);'))
