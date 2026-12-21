"""Web版の自動字幕で使う認識データを作る。
使い方: python3 scripts/webmodel.py <sherpa-onnx-sense-voice-…-int8-2024-07-17 のフォルダ>
必要な物: pip install onnx onnxruntime
本体(SenseVoiceSmall, FunASR Model License)を最適化し、重みを別ファイルに分けて、ブラウザで使うメモリを減らす。"""
import json, os, shutil, sys
import onnx
import onnxruntime as ort

src, out = sys.argv[1], "models/web"
os.makedirs(out, exist_ok=True)
so = ort.SessionOptions()
so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_EXTENDED
so.optimized_model_filepath = f"{out}/opt.onnx"
so.add_session_config_entry("session.disable_prepacking", "1")
ort.InferenceSession(f"{src}/model.int8.onnx", so, providers=["CPUExecutionProvider"])
m = onnx.load(f"{out}/opt.onnx")
meta = {p.key: p.value for p in m.metadata_props}
del m.metadata_props[:]
if os.path.exists(f"{out}/w.bin"):
    os.remove(f"{out}/w.bin")
onnx.save_model(m, f"{out}/g.onnx", save_as_external_data=True, all_tensors_to_one_file=True, location="w.bin", size_threshold=512)
os.remove(f"{out}/opt.onnx")
num = lambda k: [float(x) for x in meta[k].split(",")]
json.dump({"mean": num("neg_mean"), "std": num("inv_stddev")}, open(f"{out}/cmvn.json", "w"))
shutil.copy(f"{src}/tokens.txt", f"{out}/tokens.txt")
