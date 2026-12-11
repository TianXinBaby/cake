// 无外部资源或依赖。AudioContext 仅在用户点击开启时创建和恢复。
export function createOrderSound() {
  let context
  return {
    async enable() {
      try {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return false
        context ||= new Audio()
        await context.resume()
        return context.state === 'running'
      } catch { return false }
    },
    play() {
      try {
        if (context?.state !== 'running') return false
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.connect(gain); gain.connect(context.destination)
        oscillator.frequency.value = 880
        gain.gain.setValueAtTime(0.08, context.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.25)
        oscillator.start(); oscillator.stop(context.currentTime + 0.25)
        return true
      } catch { return false }
    },
    dispose() { try { Promise.resolve(context?.close()).catch(() => {}) } catch {} },
  }
}
