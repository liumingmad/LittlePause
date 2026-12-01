# 喝水伙伴素材与制作记录

正式版本使用真人原始照片，面部没有 AI 重绘。原图文件的 SHA-1、作者与来源可核对；在 SVG 里设置头部轮廓蒙版，搭配项目绘制的 Q 版身体，不对照片文件进行重新编码或修脸。

- 肖战：Pobediti丨肖战，2020-01-11 微博之夜照片。来源：https://commons.wikimedia.org/wiki/File:Xiao_Zhan_at_the_Weibo_Night_Ceremony_January_11_2020.jpg 。CC BY-SA 4.0。正式文件：`extension/assets/pets/xiao-zhan-photo.jpg`。
- 王一博：Aco，2018。来源：https://commons.wikimedia.org/wiki/File:%E7%8E%8B%E4%B8%80%E5%8D%9A.jpg 。CC BY 2.5。正式文件：`extension/assets/pets/wang-yibo-photo.jpg`。
- 裁切布局和人物组合视觉统一以 CC BY-SA 4.0 提供。插件内有可点击的作者、来源及许可说明。
- 旁白：本地系统 Tingting 普通中文语音，内容「主人，请喝水。」，录音 1.67 秒，`extension/assets/pets/please-drink.wav`，非演员原声或声音模仿。
- 身体与动作：SVG + CSS，登场 → 倒水 → 递杯 → 待机；角色动作不读写饮水量。饮水量仅由后台人工确认动作更新。

## 已弃用的合成头像草稿

最初通过内置 image_gen 工具（非 CLI/API 模式，透明背景）生成过两个写实头像，用于先验证构图。后来为贴合「真人原样头部」，正式版本改用上述原始照片。生成草稿保留在 `artifacts/generated-head-drafts/`，不包含在扩展安装包，也不会作为真人照片显示。

提示词记录：

### 肖战草稿

Use case: photorealistic-natural. Asset type: transparent head cutout for a small animated browser reminder companion. Create ONE photorealistic photographic head cutout of 肖战 (Xiao Zhan, Chinese actor and singer, born 1991). recognizable warm gentle smile, dark swept textured hair with a light forehead fringe, clean shaven, natural expressive eyes. Head is facing almost directly forward with a subtle friendly three-quarter turn. Capture the entire hair silhouette, both ears if visible, chin and a very small amount of neck ONLY; no shoulders, no body, no clothing, no props. Place entire head centered within a square canvas with a generous transparent margin. The face and hair should occupy roughly 75 percent of the canvas height. Soft natural studio lighting, natural skin texture, anatomically realistic adult face, no caricature, no cartoon head. This asset will be composited on a small Q-style cartoon body in a light blue suit by code. No text, no logos, no watermark. Genuinely transparent background, preserve fine hair edges.

### 王一博草稿（成功重试的提示词）

Use case: photorealistic-natural. Asset type: transparent head cutout for an animated browser reminder companion. Generate ONE photorealistic head cutout of 王一博 (Wang Yibo, Chinese actor and dancer, born 1997), recognizable adult facial features, calm friendly slight smile, clean shaven, dark short side-parted hair. Natural skin texture. Face nearly forward, subtly turned toward the viewer. Show the entire hair silhouette, ears, face and a very short neck only, no shoulders, no body, no clothing. Center on a square transparent canvas, head including hair occupies 75 percent of canvas height, generous transparent margins. Soft natural studio light. No illustration or cartoon face, no text, no logos, no other people. Genuinely transparent background; preserve fine hair edges. This face asset will be placed on a small Q-version blue-suit body by code.
