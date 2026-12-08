# dsh-editor-opener
在 Windows 版 DeepSeek Harness 聊天中按文件类型打开外部编辑器。

## 使用

1. 在 DSH 的「插件 → 添加插件」中安装本插件。
2. 在「设置 → 外部编辑器」查看检测到的编辑器，按扩展名配置规则并保存。规则从上往下匹配，可用 `.cs, .csproj`，也可用 `*` 匹配其余文件。
3. 左键点击聊天中的文件引用，或使用右键菜单的外部编辑器操作。未匹配规则或启动失败时，左键会打开侧栏预览。

默认规则把 `.cs` 交给 Trae CN。内置检测包括 Trae CN、VS Code、Cursor、Rider、Sublime Text 和 Notepad++。自定义编辑器使用绝对 `.exe` 路径，每个启动参数单独填写，支持 `{file}`、`{workspace}` 和 `{line}`。参数留空时直接传入文件路径。

插件以引用所属的会话目录为工作区，只启动该目录内的文件。Trae CN、VS Code 和 Cursor 会收到工作区和文件位置。其他编辑器的窗口选择由编辑器决定。Trae CN 沿用当前模式，可在 Trae CN 中切到 IDE 模式。左键适配依赖当前 DSH 版本的侧栏方法和聊天标记。

## 本地测试

```sh
npm test
```
