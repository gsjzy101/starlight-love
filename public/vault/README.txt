本目录用于存放由 `scripts/sync_love_data.py` 生成的端到端加密数据仓：
- `vault.enc.json`（PBKDF2-SHA256 + AES-256-GCM 双口令加密主数据包）
- `media/*.enc`（加密后的聊天图片与语音）

开源模板仓库不包含任何真实个人数据。
请先按 README.md 指引准备好你的 `profile_config.json`，运行 `scripts/sync_love_data.py` 后会自动在此处生成你自己的加密数据文件。
强烈建议将你自己的个人站点部署在 **Private 私有仓库** 中。
