# 🎵 网易云音乐播放器

一个基于 Node.js 的本地音乐播放器，使用第三方 Meting API 获取网易云音乐数据。

## 快速开始

### 1. 安装依赖（无需额外安装，Node.js 自带 curl）

确保已安装 Node.js (v12+)

### 2. 启动服务器

```bash
cd music-player-package
node server.js
```

### 3. 打开浏览器

访问 http://localhost:3000

## 使用方法

1. 在搜索框输入歌曲名或歌手名（如"周杰伦"、"晴天"）
2. 点击搜索或按回车
3. 点击列表中的歌曲开始播放
4. 使用播放/暂停、上一首/下一首按钮控制播放

## 项目结构

```
music-player-package/
├── index.html      # 播放器页面
├── server.js       # Node.js 服务器
├── package.json   # 项目配置
└── README.md      # 说明文档
```

## 技术说明

- **前端**: 纯 HTML/CSS/JavaScript，无需构建
- **后端**: Node.js 内置模块（http, fs, path, child_process）
- **音乐数据**: 通过 `api.qijieya.cn` 第三方 Meting API 获取

## 注意事项

- 仅供个人学习使用
- 音乐版权归网易云音乐所有
- 第三方 API 随时可能失效
- 不支持 VIP 歌曲播放
