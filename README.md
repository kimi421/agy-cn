# AGY-CN

Antigravity Desktop **2.41.1、2.37.0、2.33.0、2.32.1 / Windows x64** 中文界面适配，采用 MIT 许可证开源。

本项目在 [kakarotto-baroko/antigravity-2.0-zhcn](https://github.com/kakarotto-baroko/antigravity-2.0-zhcn) 的翻译词库基础上，为新版桌面客户端补充兼容性检查、显示文案替换和可恢复安装。

2.41.1 启用客户端内置的简体中文语言包，缺失的翻译可能回退到英文。恢复后使用客户端默认语言。

2.37.0 翻译 **178 类文案、477 处显示文字**，包括模型选择器的升级提示、用量面板和快捷键方案。首页问候语和设置导航另有适配。部分新版提示、在线建议和第三方内容仍为英文。

## 支持范围

- Windows 10/11 x64，Antigravity Desktop 2.41.1、2.37.0、2.33.0 或 2.32.1。
- Python 3.8+、Node.js 22+，均已加入 PATH；Windows PowerShell 5.1+。
- 仅接受 `patches/supported.json` 中登记的文件指纹。同版本不同构建也可能不兼容，此时会拒绝应用。
- 尚未适配 macOS、Linux、其他客户端版本和远程工作区。

## 让 AI 直接帮你安装

将下面整段提示词复制给具备本机终端和文件操作能力的 AI 助手：

```text
请为我的本机 Antigravity 安装这个开源中文汉化项目，并实际执行安装，不要只给我操作说明：
https://github.com/kimi421/agy-cn

先阅读仓库 README 和安装脚本，确认我的系统、Antigravity 安装位置、客户端版本及 Python/Node.js 环境。
本项目适配 Windows x64 的 Antigravity Desktop，请以仓库 README 和 patches/supported.json 中列出的版本为准。补丁生成脚本会自动识别版本并校验文件指纹。版本或指纹不兼容时停止安装并说明原因。

把仓库克隆到我可写的工作目录；已有同名目录时先检查其来源，不要覆盖我的文件。
使用 python scripts/prepare.py 先在本地生成补丁。非默认安装目录用 --install-dir 指定，生成过程不要修改真实应用。
生成成功后，确认我已保存工作并完全退出 Antigravity，再运行：
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
自定义安装目录时，安装和恢复都要传入相同的 -InstallDir；自定义用户数据目录时还要传入 -UserDataDir。

不要强行结束仍有未保存内容的客户端，不要删除或覆盖已有备份，不要上传我的应用文件、账号资料、日志或截图。
若已安装其他汉化，先确认原项目的恢复方式，不能直接覆盖。版本或指纹不兼容时停止安装并说明原因。

安装后重新打开 Antigravity，验证主界面和设置页显示正常，告诉我安装结果、备份位置，以及使用 restore.bat 或 scripts/install.ps1 -Restore 恢复英文的方法。
```

AI 助手需要具备本机操作能力，并获得你授予的相关权限；只支持聊天的助手无法直接安装。

## 安装

1. 下载本仓库 ZIP 并完整解压，或运行：

   ```powershell
   git clone https://github.com/kimi421/agy-cn.git
   cd agy-cn
   ```

2. 保存工作并完全退出 Antigravity，包括托盘里的后台客户端。
3. 双击 `install.bat`。脚本先在本地生成补丁，再校验、备份并安装。
4. 重新打开 Antigravity。

解析器 Acorn 已随源码附带并保留其 MIT 许可证，不需要执行 `npm install`，安装过程也不下载应用文件。

也可以分两步执行，先检查生成结果，再修改安装目录：

```powershell
python scripts/prepare.py
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
```

生成结果位于 `releases/<客户端版本>/`。安装和恢复脚本按当前客户端版本选择对应目录。

### 非默认安装目录

```powershell
python scripts/prepare.py --install-dir "D:\Apps\Antigravity"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1 -InstallDir "D:\Apps\Antigravity"
```

默认用户数据目录为 `%APPDATA%\Antigravity`，必要时给安装/恢复脚本同时传入 `-UserDataDir`。路径必须对应同一个客户端安装。

如果已有其他汉化，请先使用其恢复脚本还原。也可以在确认备份完整后给生成脚本传入 `--original-asar "原始备份\app.asar"` 来检查、生成文件；这不会自动接管其他项目的安装或备份记录。

## 恢复英文

保存工作并完全退出客户端，然后双击 `restore.bat`，或运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1 -Restore
```

使用自定义路径安装时，恢复也要传入同样的 `-InstallDir` 和 `-UserDataDir`。

请保留 `releases/<客户端版本>/`，其中保存了对应版本的备份和安装记录。恢复前会核对当前应用与备份的指纹。

## 实现方式

- 从使用者本机语言服务器的嵌入 ZIP 中提取界面，验证 CRC 和 SHA-256。
- 2.41.1 仅替换唯一的语言初始化调用并检查语法。旧版使用 JavaScript 语法树识别显示文字，保留页面标识、枚举值和 aria 属性比较；替换后重新解析并比对词法单元。
- 在原 `customScheme.js` 上追加汉化协议和定向请求处理，保留新版已有的插件代理、图标等代码。
- 只处理默认会话中 127.0.0.1 的 /main.js。2.41.1 使用 HTTP，允许附带匹配脚本指纹的版本参数，旧版使用 HTTPS。运行时再次校验原始界面和中文文件指纹，不匹配时使用原界面。
- 不关闭自动更新。客户端更新可能覆盖汉化，需要按新版本重新适配。

本仓库只发布汉化源码、词库、依赖和测试。应用原始文件、生成的完整界面文件、备份、运行日志、账号资料和本机截图均不包含在 GitHub 仓库或源码发布包中。

## 开发与验证

```powershell
node --test tests/translation.test.cjs tests/hook.test.cjs
python -m unittest discover -s tests -p "test_*.py" -v
```

测试使用自行编写的示例文件和临时目录，不修改真实 Antigravity。Windows 运行安装/恢复测试，其他平台跳过该部分。GitHub Actions 配置模板位于 `docs/github-actions.yml`；如需自动检查，可以在 GitHub 网页中将它保存为 `.github/workflows/validate.yml`。

贡献翻译与适配流程见 [CONTRIBUTING.md](CONTRIBUTING.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 来源与许可

上游词库来自 [antigravity-2.0-zhcn](https://github.com/kakarotto-baroko/antigravity-2.0-zhcn)，基准提交 `048f856ee6f302decdfe82dd4cf157d945b9acb7`。保留原作者 `kakarotto-baroko` 的版权与 MIT 许可证，并由 `kimi421` 维护本适配项目。

本项目源码采用 [MIT License](LICENSE)；第三方依赖及来源见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目为社区汉化工具，与 Google 官方无隶属关系。Antigravity 应用及商标的相关权利归原权利人所有，应用程序本身不随本项目重新授权。
