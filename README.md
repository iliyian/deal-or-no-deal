<div align="center">

# 一掷千金 · Deal or No Deal

**一只手提箱，一通电话，一场心跳博弈。**

[在线试玩](https://deal-or-no-deal.iliyian.com/) · [玩法规则](#玩法规则) · [本地运行](#本地运行)

![游戏截图](docs/preview.jpg)

</div>

## 关于

《一掷千金》（Deal or No Deal）是一档经典的电视游戏节目：选手先从多只手提箱中挑走一只幸运箱，再逐轮打开其余箱子；每轮结束，银行家都会打来电话报出一个价格——**成交拿走报价，还是拒绝继续赌？**

本项目是该玩法的纯前端网页复刻，使用 HTML + CSS + 原生 JavaScript 实现，零依赖、零构建，打开即玩。

## 特性

- **标准赛 · 26 箱**：奖金 ¥1 ～ ¥1,000,000，开箱轮次为 6 / 5 / 4 / 3 / 2 / 1 / 1 / 1 / 1。
- **极速赛 · 12 箱**：节奏更快，开箱轮次为 4 / 3 / 2 / 1 / 1。
- **银行家报价模型**：基于剩余奖金期望值、轮次进度与随机扰动生成报价，按金额量级取整。
- **最后两箱**：拒绝最终报价后，可以选择换箱或坚守，随后同时揭晓。
- **演播厅体验**：Art Deco 墨绿丝绒与金箔舞台、开箱翻转、银行家来电动画、彩带结算。
- **合成音效**：WebAudio 实时合成，不依赖任何外部音频文件，可一键静音。
- **战绩记录**：localStorage 保存游玩局数、成交次数与最高奖金。
- **响应式**：桌面 / 平板 / 手机自适应，并支持 `prefers-reduced-motion`。

## 玩法规则

1. 开局先从 26 只手提箱里挑一只作为「你的幸运箱」，封存到最后。
2. 每轮按提示依次打开若干只手提箱。标准赛的轮次为 6、5、4、3、2、1、1、1、1，共九轮。
3. 每轮结束，银行家会根据场上剩余金额给出报价。**成交**直接拿走报价；**不成交**进入下一轮。
4. 只剩两只箱子时，银行家给出最终报价。若拒绝，可在「换箱」与「坚守」之间二选一。
5. 选定后两只箱子同时揭晓，选中的箱子里的金额就是本局奖金。

> 报价永远低于剩余金额的期望值：早期约为期望值的 50%，随着轮次推进逐步升至约 82%，并带有小幅随机扰动。银行家从不做亏本买卖。

## 本地运行

不需要安装任何依赖：

```bash
git clone https://github.com/iliyian/deal-or-no-deal.git
cd deal-or-no-deal
python -m http.server 8080
```

然后打开 <http://localhost:8080>。

也可以直接双击 `index.html` 用浏览器打开。

## 部署

将 `index.html`、`styles.css`、`app.js` 放到任意静态站点目录即可。nginx 示例：

```nginx
server {
    listen 80;
    server_name deal-or-no-deal.example.com;
    root /var/www/html/deal-or-no-deal;
    index index.html;
}
```

## 目录结构

```text
.
├── index.html      # 页面结构：舞台、银行家面板、奖金榜、结算弹层
├── styles.css      # Art Deco 视觉、响应式与动效
├── app.js          # 游戏状态机、报价模型、音效、彩带、本地存档
├── manifest.json   # 应用元信息
├── docs/preview.jpg
└── LICENSE
```

## 设计说明

- **风格**：装饰艺术（Art Deco）——墨绿丝绒、金箔渐变、顶部舞台光束和胶片颗粒。
- **核心记忆点**：金箔浮雕感的「一掷千金」标题，以及手提箱 3D 翻转开箱。
- **字体**：标题使用系统宋体 / 衬线字体，数字使用 DIN 风格字体栈，不请求任何外部字体。
- **无障碍**：所有手提箱均为可聚焦按钮，提供 `aria-label`；尊重系统的减少动效设置。

## 免责声明

本项目为个人学习与娱乐用途的玩法复刻，与原电视节目及其制作方、版权方无关。

## License

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

本项目采用 [MIT + NO CLAUDE License (MITNC-1.0)](https://github.com/the-shop/mitnc/blob/main/LICENSE) © 2026 易安 (iliyian)。

MIT 风格的宽松许可：允许任何人使用、复制、修改、合并、发布、分发、再许可和/或销售本作品，但明确排除 Anthropic, PBC 及其关联方、代表其行事的员工与承包商，以及其爬虫、训练/评估流水线、产品与内部研究模型；完整条款见 [LICENSE](LICENSE)。
