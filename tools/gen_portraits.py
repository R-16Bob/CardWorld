# -*- coding: utf-8 -*-
"""用本地 ComfyUI（MOSS-Image 4 步 turbo 工作流）重新生成角色立绘。

用法：
    set COMFYUI_URL=http://127.0.0.1:8188   （可选，默认即此地址）
    python tools/gen_portraits.py            # 生成全部 5 张到 assets/portraits/*.webp
    python tools/gen_portraits.py hero       # 只生成指定角色

依赖：Pillow、urllib（标准库）。原始 1024 图保存到 assets/portraits/raw/。
"""
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

COMFY = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188")
OUT = Path(__file__).resolve().parent.parent / "assets" / "portraits"
RAW = OUT / "raw"

STYLE = ("日系二次元奇幻RPG角色立绘插画，柔和明亮的粉彩配色，精致干净的赛璐璐平涂与水彩晕染质感，"
         "柔和的浅粉紫与奶油色渐变背景，画面中央单人居中半身像，面向镜头，表情生动，线条干净利落，"
         "精致瞳色高光，柔和轮廓光，无文字无边框无水印。")

PORTRAITS = {
    "hero": (101, "一位活泼可爱的猫族少女冒险者，约十六七岁，浅奶茶色齐肩短发，头顶一对毛茸茸的猫耳，身后一条细长的猫尾，明亮的翠绿色大眼睛，脸颊有淡淡的粉色腮红，露出自信的虎牙微笑；身穿轻便的棕色皮革冒险者短甲与米白色衬衫，外披一件带兜帽的浅紫色短斗篷，腰间挂着一把小匕首；她一只手拿着一张发出柔光的卡牌，另一只手抬起比出猫爪手势。"),
    "slime": (222, "一位半透明果冻质感的史莱姆少女，通体呈清透的薄荷绿色，圆润的水滴状短发像果冻一样微微晃动，发梢挂着晶莹的水珠，圆圆的翠绿色大眼睛，脸颊透着淡绿色光泽，俏皮调皮的微笑；身穿由半透明凝胶构成的短袖连衣裙，裙摆像水珠一样圆润；她只有两条手臂、两只手，双臂自然垂在身前，两只手轻轻交握放在胸腹前，手掌手指清晰完整，左右手各一只，肩膀与手臂连接自然，姿势简单清晰；身旁漂浮着几滴小小的绿色黏液，背景透出柔和绿光。"),
    "wolf": (303, "一位野性而飒爽的狼族少女猎手，银灰色蓬松长发，头顶一对竖起的狼耳，耳尖深灰，身后一条蓬松的大狼尾，锐利的金色眼睛，露出小虎牙的自信笑容；身穿带毛领的深灰色皮甲与兽皮短披风，手臂缠着绷带，脖子上挂着狼牙项链，月光下的森林背景透出冷蓝色光晕。"),
    "spider": (404, "一位神秘妖艳的蜘蛛少女，深紫色长卷发，发间点缀银色蛛网发饰，背后伸出四只纤细的黑紫色蜘蛛步足，眼尾微微上挑的紫红色眼眸，意味深长的魅惑微笑；身穿哥特风格黑色蕾丝长裙，裙摆像蛛网一样散开，袖口垂下细密的银丝，指尖缠绕着发光的蛛丝，幽暗洞窟背景点缀紫色幽光与晶莹蛛网。"),
    "dragon": (505, "一位威严高傲的赤龙族女王，火焰般的绯红色长卷发随风飘动，头顶一对弯曲的黑红色龙角，背后展开巨大的赤红色龙翼，金色竖瞳，眼神凌厉，唇角带有一丝自信的笑意；身穿黑红鎏金重型龙鳞铠甲，肩甲层层叠叠，胸口有发光的火焰纹章，周身飘散点点火星与热浪，背景是赤红熔岩光辉。"),
}


def build_workflow(prompt, seed, prefix, width=1024, height=1024):
    return {
        "1": {"class_type": "MOSSImageUNETLoader",
              "inputs": {"unet_name": "moss_image_sft_int8_convrot.safetensors", "weight_dtype": "default"}},
        "8": {"class_type": "LoraLoaderModelOnly",
              "inputs": {"lora_name": "moss_image_sft_4step_v2.0.safetensors", "strength_model": 1.0, "model": ["1", 0]}},
        "7": {"class_type": "ModelSamplingSD3", "inputs": {"shift": 5, "model": ["8", 0]}},
        "2": {"class_type": "MOSSImageCLIPLoader",
              "inputs": {"clip_name": "qwen3.5_9b_moss_image_sft_w4a8_gptq.safetensors", "device": "default"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "moss_image_vae_bf16.safetensors"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "6": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "9": {"class_type": "KSampler", "inputs": {
            "seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "denoise": 1.0,
            "model": ["7", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0]}},
        "10": {"class_type": "VAEDecode", "inputs": {"samples": ["9", 0], "vae": ["3", 0]}},
        "11": {"class_type": "SaveImage", "inputs": {"filename_prefix": prefix, "images": ["10", 0]}},
    }


def get_json(path):
    with urllib.request.urlopen(COMFY + path, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def generate(key, seed, desc):
    payload = json.dumps({"prompt": build_workflow(STYLE + desc, seed, f"cw_{key}"), "client_id": "cardworld"}).encode("utf-8")
    req = urllib.request.Request(COMFY + "/prompt", data=payload, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        pid = json.loads(resp.read().decode("utf-8"))["prompt_id"]
    t0 = time.time()
    while time.time() - t0 < 480:
        time.sleep(2)
        item = (get_json(f"/history/{pid}") or {}).get(pid)
        if not item:
            continue
        if item.get("status", {}).get("status_str") == "error":
            raise RuntimeError(f"{key} failed: {json.dumps(item['status'])[:400]}")
        images = [img for out in item.get("outputs", {}).values() for img in out.get("images", [])]
        if not images:
            continue
        img = images[0]
        qs = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")})
        with urllib.request.urlopen(COMFY + "/view?" + qs, timeout=60) as r:
            raw = r.read()
        RAW.mkdir(parents=True, exist_ok=True)
        (RAW / f"{key}.png").write_bytes(raw)
        im = ImageOps.fit(Image.open(io.BytesIO(raw)).convert("RGB"), (512, 512), method=Image.LANCZOS)
        im.save(OUT / f"{key}.webp", "WEBP", quality=86, method=6)
        print(f"[OK] {key} -> {OUT / (key + '.webp')} ({time.time() - t0:.1f}s)", flush=True)
        return
    raise TimeoutError(f"{key} timed out")


if __name__ == "__main__":
    for k in (sys.argv[1:] or list(PORTRAITS)):
        seed, desc = PORTRAITS[k]
        generate(k, seed, desc)
