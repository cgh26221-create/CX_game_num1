import React from "react";

interface HowToTestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function HowToTestModal({ isOpen, onClose }: HowToTestModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        id="how-to-test-modal"
        className="w-full max-w-lg bg-white border border-neutral-100 rounded-3xl shadow-2xl p-6 relative overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-neutral-400 hover:text-neutral-600 font-sans text-xl font-bold cursor-pointer transition-colors"
        >
          &times;
        </button>

        <div className="text-center mb-5">
          <span className="text-4xl text-sky-500">🧪</span>
          <h2 className="text-2xl font-bold text-neutral-800 mt-2 font-sans">
            本地联机测试指南与解答
          </h2>
          <p className="text-xs text-neutral-400 mt-1">深度解析多浏览器窗口测试机制与技巧</p>
        </div>

        <div className="space-y-4 text-sm text-neutral-600 leading-relaxed font-sans max-h-96 overflow-y-auto pr-1">
          <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200/50 text-amber-900">
            <h3 className="font-bold text-sm mb-1">❓ 为什么在同一个浏览器开两个相同标签页无法正常测试联机？</h3>
            <p className="text-xs leading-relaxed opacity-95">
              因为<strong>浏览器会在相同源 (Same-Origin) 的所有普通标签页之间共享并同步会话状态</strong>。
              在这里，游戏使用了 <code>localStorage</code> 来存储您的<strong>玩家昵称</strong>和身份。
              如果您打开两个普通的 <code>localhost:3000</code> 标签页：
              <br />
              1. 两个页面会读写<strong>同一个</strong>本地存储空间，后输入的昵称会直接<strong>覆盖</strong>前一个。
              <br />
              2. 许多现代浏览器为省电和优化，会对<strong>同一个浏览窗口的后台非活跃标签页进行网络/计时器挂起 (Throttling)</strong>，造成状态接收阻塞或位置切换事件堵塞感。
              <br />
              3. 连接共享有可能重置相同的会话标识，直接导致角色状态混乱。
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 text-sm">💡 推荐的高效联机测试方案：</h4>
            
            <div className="flex items-start gap-3 bg-neutral-50 p-3 rounded-xl border border-neutral-100">
              <span className="text-lg">🕵️</span>
              <div>
                <h5 className="font-semibold text-neutral-800 text-xs">方案 A：使用“无痕/隐私模式” (最便捷)</h5>
                <p className="text-xs text-neutral-500 mt-0.5">
                  在普通窗口中打开一个页面，然后按 <code>Ctrl+Shift+N</code> (或 <code>Cmd+Shift+N</code>) 打开一个无痕窗口加载 <code>localhost:3000</code>。无痕模式拥有完全独立的 LocalStorage 沙箱！
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-neutral-50 p-3 rounded-xl border border-neutral-100">
              <span className="text-lg">🌐</span>
              <div>
                <h5 className="font-semibold text-neutral-800 text-xs">方案 B：两个不同厂商的浏览器</h5>
                <p className="text-xs text-neutral-500 mt-0.5">
                  一边使用 Google Chrome，一边使用 Microsoft Edge, Firefox 或 Safari。不同品牌的浏览器绝对不互通缓存与底层环境，可以实现最完美的真机对决！
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-neutral-50 p-3 rounded-xl border border-neutral-100">
              <span className="text-lg">👥</span>
              <div>
                <h5 className="font-semibold text-neutral-800 text-xs">方案 C：独立的浏览器用户配置 (Profiles)</h5>
                <p className="text-xs text-neutral-500 mt-0.5">
                  在 Chrome 等浏览器右上角点击头像，添加一个临时的“求生小分队”虚拟角色，启动全新的沙盒会话，实现多开同时保持完美状态源对应！
                </p>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold rounded-xl shadow-lg shadow-teal-500/20 active:scale-95 transition-all text-sm cursor-pointer"
        >
          我已知晓并开始测试
        </button>
      </div>
    </div>
  );
}
