# -*- coding: utf-8 -*-
"""用本地 ComfyUI + WAI (waiIllustriousSDXL_v160) 工作流生成日系奇幻RPG魔物娘立绘。

与 MOSS 版 gen_portraits.py 相互独立：
  - 本脚本读取同目录的 wai_txt2img_api.json 作为 API 工作流模板，只替换
    正向/负向/宽/高/种子/filename_prefix，不改节点结构与采样参数（除命令行显式覆盖）。
  - 输出到 assets/portraits_wai/（新目录），不会动 assets/portraits/ 里现有的 5 张图。
  - 提示词全英文 booru 标签：WAI 是 SDXL/Illustrious 系模型，用 CLIP 编码，不认中文长句。

用法（默认 python 没装 Pillow 且当前环境 pip 装不了，请用带 Pillow 的 py 启动器）：
    py tools/gen_portraits_wai.py                       # 生成内置全部 5 张，默认 1024x1024（SDXL 原生，画质最稳）
    py tools/gen_portraits_wai.py hero                  # 只生成指定角色
    py tools/gen_portraits_wai.py hero --width 512 --height 512   # 低显存/快速模式（实测 512 会偏色、构图易漂）
    py tools/gen_portraits_wai.py newhero --prompt "1girl, ..." --seed 909   # 临时画新角色

实测（RTX 3060 Laptop 6GB，hero）：1024² 约 30s、768² 约 20s、512² 约 15-45s，均未爆显存；
成品统一后处理为 512x512 WebP q86，分布在 assets/portraits_wai/。

新增常驻角色：在 PORTRAITS 里加一条即可（英文标签，不要中文）。
环境变量 COMFYUI_URL 可改地址，默认 http://127.0.0.1:8188。
"""
import argparse
import copy
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

COMFY = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188")
ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = Path(__file__).resolve().with_name("wai_txt2img_api.json")
OUT = ROOT / "assets" / "portraits_wai"
RAW = OUT / "raw"

FINAL_SIZE = (512, 512)          # 交付尺寸，与 assets/portraits/*.webp 一致
WEBP_QUALITY = 86

# 固定风格前缀：柔和粉彩 + 赛璐璐/水彩 + 浅粉紫奶油渐变背景 + 居中半身像面向镜头
STYLE = (
    "masterpiece, best quality, amazing quality, absurdres, "
    "1girl, solo, upper body, centered, looking at viewer, front view, "
    "anime illustration, fantasy RPG character portrait, game character design, "
    "soft pastel colors, bright pastel color palette, cel shading, watercolor texture, "
    "clean lineart, soft lighting, rim light, detailed eyes, eye highlights, expressive face, "
    "gradient background, pale lavender and cream gradient background, soft bokeh, light particles"
)

# 追加到 JSON 原有负向（原有那串含 anti-furry/anti-anthro，是猫娘/狼妹不兽人化的关键，保留）
NEG_EXTRA = (
    "lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
    "multiple girls, bad anatomy, bad hands, extra fingers, missing fingers"
)

# 保留魔物娘核心特征，弱化易崩的细碎设定（多手交握、精确步足数量等）
PORTRAITS = {
    "hero": {
        "seed": 111,
        "prompt": (
            "cat girl, cat ears, cat tail, kemonomimi, short beige hair, shoulder-length hair, "
            "bright green eyes, fang, cheerful smile, blush, waving, one hand raised, "
            "light leather armor, brown leather vest, white blouse, purple hooded cape, "
            "leather strap, small dagger sheathed at hip, energetic adventurer"
        ),
        # 只要轻便皮甲，避免 WAI 把 armor 画成板甲/重甲
        "neg_extra": ("lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
                      "multiple girls, bad anatomy, bad hands, extra fingers, missing fingers, "
                      "heavy armor, plate armor, metal armor, pauldrons, breastplate, gauntlets, holding object"),
    },
    "slime": {
        "seed": 222,
        "prompt": (
            "slime girl, translucent body, glossy, mint green hair, watery bob cut, green eyes, "
            "playful smile, translucent gel dress, sleeveless dress, standing, hands at sides, "
            "floating green droplets, green glow, soft mint background"
        ),
    },
    "wolf": {
        "seed": 303,
        "prompt": (
            "wolf girl, wolf ears, wolf tail, fluffy tail, silver grey long hair, golden eyes, "
            "sharp eyes, fang, confident smile, dark grey leather armor, fur collar, fur-trimmed cloak, "
            "bandaged arm, wolf fang necklace, moonlight, night forest background, cool blue lighting"
        ),
    },
    "spider": {
        "seed": 405,
        "prompt": (
            "spider girl, arachne, spider legs, spider legs from back, eight spider legs, "
            "dark purple long hair, wavy hair, silver spiderweb hair ornament, purple eyes, red eyeshadow, "
            "seductive smile, black gothic lace dress, long sleeves, spiderweb pattern, glowing spider silk, "
            "giant spiderweb, dark cave background, purple glow"
        ),
        # 蜘蛛步足会被 extra limbs 类负向误伤，这条角色不追加肢体类负向；另压第三只眼
        "neg_extra": ("lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
                      "multiple girls, bad hands, third eye, extra eyes"),
    },
    "dragon": {
        "seed": 505,
        "prompt": (
            "dragon girl, dragon horns, curved black and red horns, long red wavy hair, flowing hair, "
            "red dragon wings, large wings, golden slit pupils, sharp eyes, confident smirk, "
            "black and red scale armor, gold trim, layered shoulder armor, glowing flame emblem on chest, "
            "floating embers, red lava glow background"
        ),
    },
    "katerina": {
        "seed": 607,
        "prompt": (
            "vampire girl, young maiden, teenage girl, cute, elegant, "
            "long purple hair, wavy hair, bat ears, crimson red eyes, glowing red eyes, fang, "
            "red rose hair ornament, rose corsage, "
            "black and purple gothic dress, frilled dress, lace trim, ribbon, "
            "holding lace parasol, black lace parasol over shoulder, standing, gentle smile, "
            "twilight, pale lavender and purple gradient background, floating rose petals, small bats"
        ),
        # 少女感（不要贵妇人/幼态），且吸血鬼避免阳光
        "neg_extra": ("lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
                      "multiple girls, bad anatomy, bad hands, extra fingers, missing fingers, "
                      "mature female, milf, old woman, wrinkles, sunlight, sun, daytime, "
                      "casual clothes, modern clothes, school uniform"),
    },
    "antimeme": {
        "seed": 808,
        "prompt": (
            "silver hair, long silver hair, purple eyes, glowing purple eyes, young girl, witch, "
            "wide-brimmed witch hat, dark purple witch dress, gothic, layered lace, "
            "silver thread spiderweb embroidery, cold glint, tight corset, obsidian gems, "
            "pale thorn lace trim at neckline, pale thorn lace trim at cuffs, long witch robe, "
            "standing, half-closed eyes, half-lidded eyes, droopy eyes, sleepy eyes, languid expression, "
            "lazy, relaxed, soft smirk, head tilt, floating purple glowing particles, soft moonlight"
        ),
        # 魔女帽与长袍是核心识别点，压掉不带帽/现代装/头饰缺失
        "neg_extra": ("lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
                      "multiple girls, bad anatomy, bad hands, extra fingers, missing fingers, "
                      "casual clothes, modern clothes, school uniform, bare head, no hat, "
                      "short dress, pants"),
    },
    "artificialhero": {
        "seed": 909,
        "prompt": (
            "blue hair, short hair, double braided hair, twin braids, blue ribbon, blue eyes, "
            "childlike face, delicate facial features, cute face, doll-like, round cheeks, "
            "large eyes, small mouth, porcelain skin, expressionless, expressionless eyes, deadpan, "
            "stoic, serious, cold gaze, artificial hero, "
            "military uniform, dark blue jacket, gold trim, gold buttons, medal, epaulettes, "
            "upper body, from waist up, chest visible, centered, "
            "cool blue light, floating light particles"
        ),
        # 半身像构图：参考里的 skirt / white thigh high socks / combat boots 属腰以下，会被裁掉，故不写入；
        # 也不要 belt / sword / scabbard（会把取景拉低、脸变小）；压掉笑容，保持无表情但脸要幼态精致
        "neg_extra": ("lowres, blurry, jpeg artifacts, watermark, text, signature, border, frame, "
                      "multiple girls, bad anatomy, bad hands, extra fingers, missing fingers, "
                      "smile, grinning, laughing, blush, open mouth, casual clothes, modern clothes, "
                      "school uniform, frills, lace, belt, sword, weapon, wide shot, full body, "
                      "cowboy shot, small head, distant, sharp eyes, angular face, mature face, wrinkles, "
                      "close-up, headshot, face only, cropped head"),
    },
}


def log(msg):
    print(msg, flush=True)


def load_template():
    with open(TEMPLATE, "r", encoding="utf-8") as f:
        wf = json.load(f)
    expect = {"3": "CLIPTextEncode", "4": "CLIPTextEncode", "5": "KSampler",
              "6": "EmptyLatentImage", "9": "SaveImage"}
    for nid, cls in expect.items():
        got = wf.get(nid, {}).get("class_type")
        if got != cls:
            raise RuntimeError(f"模板节点 {nid} 应为 {cls}，实际为 {got}；wai_txt2img_api.json 结构变了，请检查")
    return wf


def build_workflow(prompt, seed, prefix, width, height, steps, cfg, sampler, scheduler, neg_text):
    wf = load_template()
    wf["3"]["inputs"]["text"] = STYLE + ", " + prompt          # 正向（占位符 {{prompt}}）
    wf["4"]["inputs"]["text"] = neg_text                      # 负向
    wf["6"]["inputs"]["width"] = int(width)                   # 占位符必须替换成 int，字符串会被 ComfyUI 拒绝
    wf["6"]["inputs"]["height"] = int(height)
    wf["6"]["inputs"]["batch_size"] = 1
    wf["5"]["inputs"]["seed"] = int(seed)
    wf["5"]["inputs"]["steps"] = int(steps)
    wf["5"]["inputs"]["cfg"] = float(cfg)
    wf["5"]["inputs"]["sampler_name"] = sampler
    wf["5"]["inputs"]["scheduler"] = scheduler
    wf["5"]["inputs"]["denoise"] = 1.0
    wf["9"]["inputs"]["filename_prefix"] = prefix

    leftover = []

    def scan(obj, path=""):
        if isinstance(obj, dict):
            for k, v in obj.items():
                scan(v, f"{path}.{k}")
        elif isinstance(obj, list):
            for i, v in enumerate(obj):
                scan(v, f"{path}[{i}]")
        elif isinstance(obj, str) and "{{" in obj:
            leftover.append(path)

    scan(wf)
    if leftover:
        raise RuntimeError("模板里仍有未替换的占位符：" + ", ".join(leftover))
    return wf


def http_json(path, timeout=30):
    with urllib.request.urlopen(COMFY + path, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def generate(key, spec, args):
    w, h = int(args.width), int(args.height)
    seed = int(args.seed if args.seed is not None else spec.get("seed", 0))
    prompt = spec["prompt"]
    neg = load_template()["4"]["inputs"]["text"]
    extra_neg = args.neg if args.neg is not None else spec.get("neg_extra", NEG_EXTRA)
    neg_text = (neg + ", " + extra_neg).strip(", ")

    wf = build_workflow(prompt, seed, f"{args.prefix}_{key}", w, h,
                        args.steps, args.cfg, args.sampler, args.scheduler, neg_text)
    payload = json.dumps({"prompt": wf, "client_id": "cardworld-wai"}).encode("utf-8")
    req = urllib.request.Request(COMFY + "/prompt", data=payload,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        raise RuntimeError(f"{key} 提交失败 HTTP {e.code}: {body[:600]}")
    if data.get("node_errors"):
        raise RuntimeError(f"{key} 节点错误: {json.dumps(data['node_errors'], ensure_ascii=False)[:600]}")
    pid = data["prompt_id"]

    t0 = time.time()
    while time.time() - t0 < args.timeout:
        time.sleep(2)
        item = (http_json(f"/history/{pid}") or {}).get(pid)
        if not item:
            continue
        if item.get("status", {}).get("status_str") == "error":
            raise RuntimeError(f"{key} 生成失败: {json.dumps(item['status'], ensure_ascii=False)[:600]}")
        images = [img for out in item.get("outputs", {}).values() for img in out.get("images", [])]
        if not images:
            continue
        img = images[0]
        qs = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""),
                                     "type": img.get("type", "output")})
        with urllib.request.urlopen(COMFY + "/view?" + qs, timeout=120) as r:
            raw = r.read()
        took = time.time() - t0

        RAW.mkdir(parents=True, exist_ok=True)
        OUT.mkdir(parents=True, exist_ok=True)
        raw_path = RAW / f"{key}_{w}x{h}_s{seed}.png"
        raw_path.write_bytes(raw)
        if args.no_webp:
            log(f"[OK] {key} -> {raw_path} ({w}x{h}, {took:.1f}s)")
            return
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        if im.size != FINAL_SIZE:
            im = ImageOps.fit(im, FINAL_SIZE, method=Image.LANCZOS)
        webp_path = OUT / f"{key}.webp"
        im.save(webp_path, "WEBP", quality=WEBP_QUALITY, method=6)
        log(f"[OK] {key} ({w}x{h}, seed {seed}, {took:.1f}s) -> {webp_path}  raw: {raw_path.name}")
        return
    raise TimeoutError(f"{key} 超时（{args.timeout}s）")


def main():
    ap = argparse.ArgumentParser(description="WAI 工作流生成魔物娘立绘（输出到 assets/portraits_wai/，不覆盖旧图）")
    ap.add_argument("names", nargs="*", help="角色 key（默认内置全部），或配合 --prompt 画临时新角色")
    ap.add_argument("--prompt", help="临时新角色的英文标签提示词（STYLE 会自动拼在前面）")
    ap.add_argument("--seed", type=int, help="覆盖种子")
    ap.add_argument("--width", type=int, default=1024, help="生成宽（默认 1024=SDXL 原生；512/768 更省显存但画质与配色易漂）")
    ap.add_argument("--height", type=int, default=1024)
    ap.add_argument("--steps", type=int, default=27)
    ap.add_argument("--cfg", type=float, default=4.5)
    ap.add_argument("--sampler", default="euler_ancestral")
    ap.add_argument("--scheduler", default="karras")
    ap.add_argument("--neg", help="覆盖追加负向词（默认 NEG_EXTRA）")
    ap.add_argument("--prefix", default="cw_wai", help="ComfyUI 输出文件前缀")
    ap.add_argument("--out-dir", type=Path, help="成品目录（默认 assets/portraits_wai）")
    ap.add_argument("--raw-dir", type=Path, help="原图目录（默认 <out-dir>/raw）")
    ap.add_argument("--no-webp", action="store_true", help="只保存原图 PNG，不做 512 WebP")
    ap.add_argument("--timeout", type=int, default=600)
    ap.add_argument("--list", action="store_true", help="列出内置角色")
    args = ap.parse_args()

    global OUT, RAW
    if args.out_dir:
        OUT = Path(args.out_dir)
    if args.raw_dir:
        RAW = Path(args.raw_dir)
    elif args.out_dir:
        RAW = OUT / "raw"
    OUT = Path(OUT)
    RAW = Path(RAW)

    if args.list:
        for k, v in PORTRAITS.items():
            log(f"{k}: seed={v['seed']} prompt={v['prompt']}")
        return

    names = args.names
    if args.prompt:
        if len(names) != 1:
            ap.error("--prompt 需要且只能指定一个角色 key，例如：... newboss --prompt \"1girl, ...\"")
        jobs = [(names[0], {"seed": args.seed if args.seed is not None else 1, "prompt": args.prompt})]
        if args.seed is None:
            args.seed = 1
    else:
        if not names:
            names = list(PORTRAITS)
        unknown = [n for n in names if n not in PORTRAITS]
        if unknown:
            ap.error(f"未知角色: {unknown}；内置可选: {list(PORTRAITS)}；画新角色请加 --prompt")
        jobs = [(n, PORTRAITS[n]) for n in names]

    for key, spec in jobs:
        generate(key, spec, args)


if __name__ == "__main__":
    main()
