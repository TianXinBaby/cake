import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOrderSound } from './orderSound.js'

let context, Audio, oscillator, gain
beforeEach(() => {
  oscillator = { connect: vi.fn(), frequency: { value: 0 }, start: vi.fn(), stop: vi.fn() }
  gain = { connect: vi.fn(), gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } }
  context = {
    state: 'suspended', currentTime: 12, destination: {},
    resume: vi.fn(async () => { context.state = 'running' }),
    close: vi.fn(async () => { context.state = 'closed' }),
    createOscillator: vi.fn(() => oscillator), createGain: vi.fn(() => gain),
  }
  Audio = vi.fn(function () { return context })
  vi.stubGlobal('AudioContext', Audio)
  vi.stubGlobal('webkitAudioContext', undefined)
})
afterEach(() => vi.unstubAllGlobals())

describe('新订单声音仅在用户主动启用后播放', () => {
  it('创建提醒器和未授权play不会创建AudioContext或尝试播放', () => {
    const sound = createOrderSound()
    expect(sound.play()).toBe(false)
    expect(Audio).not.toHaveBeenCalled()
    expect(context.resume).not.toHaveBeenCalled()
    expect(context.createOscillator).not.toHaveBeenCalled()
    sound.dispose()
    expect(context.close).not.toHaveBeenCalled()
  })

  it('主动enable才创建并恢复上下文；一次play产生一次短提示音', async () => {
    const sound = createOrderSound()
    await expect(sound.enable()).resolves.toBe(true)
    expect(Audio).toHaveBeenCalledTimes(1)
    expect(context.resume).toHaveBeenCalledTimes(1)
    expect(context.createOscillator).not.toHaveBeenCalled()
    expect(sound.play()).toBe(true)
    expect(context.createOscillator).toHaveBeenCalledTimes(1)
    expect(oscillator.connect).toHaveBeenCalledWith(gain)
    expect(gain.connect).toHaveBeenCalledWith(context.destination)
    expect(oscillator.frequency.value).toBe(880)
    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0.08, 12)
    expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.001, 12.25)
    expect(oscillator.start).toHaveBeenCalledTimes(1)
    expect(oscillator.stop).toHaveBeenCalledExactlyOnceWith(12.25)
  })

  it('重复主动开启复用同一个上下文，不主动播放声音', async () => {
    const sound = createOrderSound()
    await sound.enable(); await sound.enable()
    expect(Audio).toHaveBeenCalledTimes(1)
    expect(context.resume).toHaveBeenCalledTimes(2)
    expect(context.createOscillator).not.toHaveBeenCalled()
  })

  it('浏览器禁止自动播放时安全返回false，用户再次开启成功后才可播放', async () => {
    context.resume.mockRejectedValueOnce(new DOMException('需要用户手势', 'NotAllowedError'))
    const sound = createOrderSound()
    await expect(sound.enable()).resolves.toBe(false)
    expect(sound.play()).toBe(false)
    expect(context.createOscillator).not.toHaveBeenCalled()
    await expect(sound.enable()).resolves.toBe(true)
    expect(sound.play()).toBe(true)
    expect(Audio).toHaveBeenCalledTimes(1)
  })

  it('resume完成但仍suspended不能报告启用成功或播放', async () => {
    context.resume.mockResolvedValue(undefined)
    const sound = createOrderSound()
    await expect(sound.enable()).resolves.toBe(false)
    expect(sound.play()).toBe(false)
  })

  it('浏览器不支持Web Audio时保留可降级的false结果，不抛出异常', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const sound = createOrderSound()
    await expect(sound.enable()).resolves.toBe(false)
    expect(sound.play()).toBe(false)
    expect(() => sound.dispose()).not.toThrow()
  })

  it('支持webkitAudioContext兼容入口，同样等待主动enable', async () => {
    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', Audio)
    const sound = createOrderSound()
    expect(Audio).not.toHaveBeenCalled()
    await expect(sound.enable()).resolves.toBe(true)
    expect(sound.play()).toBe(true)
  })

  it('创建音频上下文失败安全降级，不导致业务异常', async () => {
    Audio.mockImplementationOnce(function () { throw new Error('音频设备不可用') })
    const sound = createOrderSound()
    await expect(sound.enable()).resolves.toBe(false)
    expect(sound.play()).toBe(false)
    await expect(sound.enable()).resolves.toBe(true)
  })

  it.each(['createOscillator', 'createGain'])('播放阶段%s失败安全降级', async (method) => {
    const sound = createOrderSound()
    await sound.enable()
    context[method].mockImplementation(() => { throw new Error('设备错误') })
    expect(sound.play()).toBe(false)
  })

  it('提示音启动失败安全降级，不向调用页面抛错', async () => {
    const sound = createOrderSound()
    await sound.enable()
    oscillator.start.mockImplementation(() => { throw new Error('播放被拒绝') })
    expect(sound.play()).toBe(false)
  })

  it('dispose关闭已创建的音频上下文，关闭后不再播放', async () => {
    const sound = createOrderSound()
    await sound.enable()
    sound.dispose(); await Promise.resolve()
    expect(context.close).toHaveBeenCalledTimes(1)
    expect(sound.play()).toBe(false)
  })

  it.each(['throw', 'reject'])('dispose关闭%s也不产生未处理异常', async (failure) => {
    const sound = createOrderSound()
    await sound.enable()
    if (failure === 'throw') context.close.mockImplementation(() => { throw new Error('关闭失败') })
    else context.close.mockRejectedValue(new Error('关闭失败'))
    expect(() => sound.dispose()).not.toThrow()
    await Promise.resolve(); await Promise.resolve()
  })
})
