import './game.css'
import { TextureLoader } from 'three'
import { contextOptions, mobile } from './display'
import { end, mid, peak, progressAt, starts, type Start } from './whistler'
import { skiSpeed, snowTime } from './speed'
import { Game } from './game'
import { Input } from './input'
import { Sound, read, save } from './audio'
import type { Phase, Stop } from './day'
import { clamp, smooth } from './maths'

type Page = Phase | 'destinations' | 'paused' | 'help' | 'sound' | 'board'
const get = (id: string) => document.getElementById(id)!
const canvas = document.querySelector('canvas')!
const sound = new Sound()
function toTime(seconds: number) {
  const tenths = Math.round(seconds * 10)
  return Math.floor(tenths / 600) + ':' + ((tenths % 600) / 10).toFixed(1).padStart(4, '0')
}
const metres = (n: number) => Math.round(n).toLocaleString('en-US') + ' m'
const on = (id: string, action: () => void) => get(id).addEventListener('click', action)

function play(game: Game) {
  let page: Page = 'title',
    parent: Page = 'title',
    dirty = true
  let last = performance.now(),
    lastPointer = last
  const body = document.body
  const nav = document.querySelector('nav')!
  const atStart = () => page === 'title' || page === game.origin
  const input = new Input(
    canvas,
    () => atStart() || page === 'run' || page === 'plaza' || page === 'arrival' || page === 'cafe',
    game.chase,
    () => game.player.walking,
    () => page === 'cafe' || !!game.rest,
    (x, y) => {
      const target = game.atTable(x, y)
      if (target === 'map') panel('board')
      if (target === 'cup') game.drink()
    },
  )
  const speed = get('kms'),
    tally = get('gateTally'),
    midStop = get('midStop'),
    progress = document.querySelector<HTMLElement>('.progress')!
  const look = get('sensitivity') as HTMLInputElement
  const orbit = game.chase.orbit
  orbit.sensitivity = clamp(read('sensitivity', game.chase.reduced ? 0.8 : 1), 0.4, 1.6)
  look.value = String(Math.round(100 * orbit.sensitivity))
  look.addEventListener('input', () => {
    orbit.sensitivity = look.valueAsNumber / 100
    save('sensitivity', orbit.sensitivity)
  })
  const best = new Map<string, number>()
  let selectedRun: number | undefined
  const playing = () => ['run', 'plaza', 'arrival', 'cafe', 'ride', 'station'].includes(page)
  const onRun = () => game.phase === 'run' || game.phase === 'station'
  const approach = () => page === 'arrival' || page === 'plaza'
  function show(next: Page) {
    // Landing, village movement and boarding each need a fresh input.
    input.clear((page === 'run' && next === 'arrival') || (page === 'arrival' && next === 'plaza'))
    if (page === 'board') {
      // The physical map at the café always shows the most recent descent.
      if (onRun() || (selectedRun !== undefined && selectedRun !== game.laps.length - 1)) game.highlight()
      selectedRun = undefined
    }
    page = next
    body.dataset.screen = next
    last = performance.now()
    dirty = true
    body.classList.remove('quiet')
    get('title').inert = next !== 'title'
    nav.inert = ['help', 'sound', 'board', 'destinations'].includes(next)
    if (next === 'run') {
      const origin = starts[game.origin].name
      progress.style.setProperty('--station', 100 * progressAt(mid.s, game.origin) + '%')
      progress.style.setProperty('--progress', 100 * progressAt(game.player.s, game.origin) + '%')
      progress.setAttribute('aria-description', origin + ' to village. Gondola at Midstation.')
    }
    get('recover').hidden = game.phase !== 'run'
    get('pauseVillage').hidden = game.phase === 'plaza' || game.phase === 'cafe'
    midStop.hidden = next !== 'run' || !game.nearMidstation
    get('pauseEnd').hidden = !game.last
    get('change').hidden = !!game.last
    const visiting = !game.last && ['plaza', 'cafe', 'ride'].includes(game.phase)
    get('restart').textContent = onRun() ? 'Restart run' : visiting ? 'Start ski' : 'Ski again'
    get('endDay').textContent = visiting ? 'Back to start' : 'Finish day'
    if (next === 'plaza' || next === 'arrival') {
      const split = get('split')
      const finish = game.player.elapsed > 0 ? game.last : undefined
      split.classList.toggle('map-only', !finish)
      split.textContent = finish ? toTime(finish.seconds) + '  ↗' : 'Trail map'
      split.setAttribute('aria-label', finish ? 'Open run results' : 'Open trail map')
    }
    const focus = {
      destinations: 'liftMidstation',
      paused: 'resume',
      help: 'closeHelp',
      sound: 'closeSound',
      board: 'closeMap',
      done: 'again',
    }[next as 'paused']
    ;(focus ? get(focus) : canvas).focus({ preventScroll: true })
    actionLabel()
  }
  let firstPush = true
  function start(origin: Start = game.origin) {
    sound.wake()
    if (firstPush) {
      firstPush = false
      progress.classList.add('hint')
      setTimeout(() => progress.classList.remove('hint'), 3600)
    }
    game.start(origin)
    show('run')
  }
  function pause() {
    if (playing()) show('paused')
  }
  function resume() {
    sound.wake()
    show(game.phase)
  }
  function panel(next: 'sound' | 'help' | 'board') {
    if (playing() && next !== 'board') pause()
    parent = page
    if (next === 'board') {
      progress.classList.remove('hint')
      renderBoard()
    }
    show(next)
  }
  function back() {
    if (page === 'help' || page === 'sound' || page === 'board') {
      show(parent)
      return
    }
    if (page === 'destinations') show('plaza')
    else if (page === 'paused') resume()
    else if (page === 'cafe') {
      game.leaveCafe()
      show('plaza')
    } else if (page === 'plaza' && game.rest) {
      game.toggleSeat()
      input.clear()
    } else if (page === 'station') keepSkiing()
    else if (page === 'ride') skip()
    else if (playing()) pause()
  }
  function stopAtMidstation() {
    if (page !== 'run' || !game.nearMidstation) return
    game.stopAtMidstation()
    show('station')
  }
  function keepSkiing() {
    game.keepSkiing()
    show(game.phase)
  }
  function depart() {
    if (game.chase.reduced) game.completeRide()
    show(game.phase)
  }
  function skip() {
    game.completeRide()
    show(game.phase)
  }
  function toStart() {
    game.ready(true)
    show('title')
  }
  function finish() {
    if (!game.last) return
    game.finish()
    get('finished').textContent = 'Whistler Mountain'
    get('duration').textContent = String(game.laps.length)
    get('drop').textContent = metres(game.vertical)
    get('top').textContent = skiSpeed(Math.max(...game.laps.map((l) => l.top))) + ' km/h'
    get('record').textContent = snowTime(game.laps.reduce((a, b) => a + b.seconds, 0))
    show('done')
  }
  function renderBoard() {
    get('paper').appendChild(game.paper)
    const live = onRun()
    get('closeMap').textContent = live && page === 'run' ? 'Resume' : 'Back'
    get('log').querySelector('h2')!.textContent = 'Trail map'
    if (live) {
      const here = game.showPosition()
      get('log').querySelector('h2')!.textContent = here.section
      get('daySum').textContent = metres(here.elevation) + ' elevation  ·  ' + here.progress + '% down'
      get('history').textContent =
        game.gateCount + ' / ' + game.gateTotal + ' gates   ·   ' + toTime(game.player.elapsed)
      get('lap').hidden = get('endMap').hidden = true
      return
    }
    get('daySum').textContent = game.last
      ? game.laps.length +
        (game.laps.length > 1 ? ' runs' : ' run') +
        '  ·  ' +
        metres(game.vertical) +
        ' vertical'
      : (end - peak) / 1000 + ' km  ·  1,325 m vertical'
    get('history').innerHTML = game.laps
      .slice()
      .reverse()
      .map((lap, i) => {
        const run = game.laps.length - i
        const select =
          game.laps.length > 1
            ? ` tabindex="0" role="button" aria-pressed="${i === 0}" data-index="${run - 1}"`
            : ''
        const score = lap.gates.filter(Boolean).length + '/' + lap.gates.length + ' gates'
        const jump = '   ·   Jump height ' + (lap.highestJump ? lap.highestJump.toFixed(1) : '0') + ' m'
        return `<article${select}><b>Run ${run} · ${starts[lap.origin].name}</b><p>${score}${jump}   ·   ${skiSpeed(lap.top)} km/h</p></article>`
      })
      .join('')
    get('history').scrollTop = 0
    get('endMap').hidden = game.phase === 'done' || !game.last
    get('lap').hidden = game.phase === 'done' || !game.last
  }
  function selectTrack(event: Event) {
    const chosen = (event.target as Element).closest<HTMLElement>('article[data-index]')
    if (!chosen) return
    event.preventDefault()
    for (const item of get('history').querySelectorAll('article'))
      item.setAttribute('aria-pressed', String(item === chosen))
    selectedRun = Number(chosen.dataset.index)
    game.highlight(selectedRun)
  }
  get('history').addEventListener('click', selectTrack)
  get('history').addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'Space') selectTrack(e)
  })
  const stopNames = { cafe: 'Café', lift: 'Gondola', board: 'Board' }
  function waypoint(id: string, stop: Stop | undefined, arrow: boolean) {
    const el = get(id)
    if (el.hidden === !!stop) el.hidden = !stop
    if (stop && el.dataset.stop !== stop) {
      el.dataset.stop = stop
      el.textContent = arrow ? '← ' + stopNames[stop] : stopNames[stop] + ' →'
    }
  }
  function actionLabel() {
    const at = game.nearby,
      moving = page === 'plaza' && (game.travelling || game.player.speed > 3.3)
    const stop = page === 'plaza' && !moving ? at : undefined
    const walking = game.player.walking
    const gear = get('boots')
    gear.hidden = page !== 'plaza' || !game.canChange
    const name = walking ? 'Put on skis' : 'Take off skis'
    if (gear.textContent !== name) gear.textContent = name
    const recover = !walking && page === 'plaza' && !moving && !stop && game.player.speed < 0.18
    const building = page === 'plaza' && game.buildingSpot && game.snowmanStage < 3
    const cocoa = get('sip') as HTMLButtonElement
    cocoa.hidden = page !== 'cafe' || game.clock < 3.28
    cocoa.disabled = game.sip > 0
    get('photo').hidden = page !== 'plaza' || !game.photoSpot
    let label = ''
    if (building) label = ['Build snowman', 'Add the head', 'Hat & scarf'][game.snowmanStage]
    else if (page === 'plaza' && game.rest) label = game.rest.rising ? '' : 'Stand up'
    else if (page === 'plaza' && game.bench) label = game.bench.name
    else if (page === 'ride') label = 'Skip ride'
    else if (page === game.origin) label = game.last ? 'Ski again' : 'Start ski'
    else if (page === 'cafe') label = walking ? 'Back to village' : 'Back to skis'
    else if (stop) label = { board: 'Trail board', lift: 'Ride gondola', cafe: 'Take a seat' }[stop]
    else if (recover) label = 'Glide to plaza'
    const action = get('action') as HTMLButtonElement
    action.disabled = building && game.buildTime < 1
    if (action.textContent !== label) action.textContent = label
    if (!!label !== action.classList.contains('visible')) action.classList.toggle('visible', !!label)
    const destination = walking ? undefined : stop
    waypoint(
      'leftStop',
      destination === 'board' ? 'cafe' : destination === 'lift' ? 'board' : undefined,
      true,
    )
    waypoint(
      'rightStop',
      destination === 'board' ? 'lift' : destination === 'cafe' ? 'board' : undefined,
      false,
    )
  }
  for (const id of ['leftStop', 'rightStop'])
    on(id, () => {
      input.clear()
      game.headTo(get(id).dataset.stop as Stop)
      canvas.focus()
    })
  function act() {
    if (page === 'ride') skip()
    else if (atStart()) start()
    else if (page === 'cafe') back()
    else if (page === 'plaza') {
      if (game.buildingSpot) {
        game.build()
        canvas.focus()
        return
      }
      if (game.rest || game.bench) {
        input.clear()
        game.toggleSeat()
        actionLabel()
        canvas.focus({ preventScroll: true })
        return
      }
      if (game.travelling || game.player.speed > 3.3) return
      const stop = game.nearby
      if (!stop) {
        if (game.player.speed < 0.18) game.headTo('board')
        return
      }
      if (stop === 'board') panel('board')
      else if (stop === 'lift') show('destinations')
      else {
        game.chase.orbit.reset()
        game.visit(stop)
        show(game.phase)
      }
    }
  }
  function updateSound() {
    const off = sound.muted || !(sound.fx || sound.music)
    body.classList.toggle('muted', off)
    get('mute').textContent = off ? 'Unmute' : 'Mute all'
    for (const key of ['music', 'fx'] as const) {
      const slider = get(key) as HTMLInputElement
      slider.value = String(Math.round(sound[key] * 100))
    }
  }
  function mute() {
    if (!sound.music && !sound.fx && !sound.muted) sound.setVolume('fx', 0.76)
    else sound.toggle()
    updateSound()
  }
  async function fullscreen() {
    if (!document.fullscreenEnabled) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      /* Some embedded views don't allow fullscreen. */
    }
    if (page === 'run') canvas.focus()
  }
  if (!document.fullscreenEnabled) get('fullscreen').style.display = 'none'
  document.addEventListener('fullscreenchange', () => {
    const text = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'
    get('fullscreen').title = text + ' (F)'
    get('fullscreen').setAttribute('aria-label', text)
  })

  on('ski', () => start('midstation'))
  on('startSummit', () => start('summit'))
  on('stayVillage', back)
  const liftChoices = {
    liftMidstation: 'midstation',
    liftRoundhouse: 'roundhouse',
    liftSummit: 'summit',
  } as const satisfies Record<string, Start>
  const liftButtons = [...Object.keys(liftChoices), 'stayVillage']
  for (const [id, target] of Object.entries(liftChoices)) {
    on(id, () => {
      if (page !== 'destinations') return
      sound.wake()
      game.visit('lift', target)
      depart()
    })
  }
  on('rideDown', () => {
    sound.wake()
    game.rideToVillage()
    depart()
  })
  on('midStop', stopAtMidstation)
  on('keepSkiing', keepSkiing)
  on('toSummit', () => {
    game.rideFromMidstation('summit')
    depart()
  })
  on('toVillage', () => {
    game.rideFromMidstation('village')
    depart()
  })
  on('pauseVillage', () => {
    sound.wake()
    game.goToVillage()
    show('plaza')
  })
  on('action', act)
  on('photo', () => {
    game.photograph()
    canvas.focus()
  })
  on('sip', () => {
    game.drink()
    canvas.focus()
  })

  function boots() {
    if (page !== 'plaza') return
    if (game.canChange) input.clear()
    game.changeGear()
    actionLabel()
    canvas.focus({ preventScroll: true })
  }
  on('boots', boots)
  on('again', () => {
    game.newDay()
    show('title')
  })
  on('endMap', finish)
  on('endDay', () => (game.last ? finish() : toStart()))
  on('pauseEnd', finish)
  on('pause', pause)
  on('resume', resume)
  function recover() {
    if (game.phase !== 'run') return
    game.rejoin()
    if (page === 'paused') resume()
  }
  on('recover', recover)
  on('restart', () => start())
  on('change', toStart)
  on('lap', () => start())
  for (const id of ['trailMap', 'split', 'back', 'pauseMap', 'returnMap']) on(id, () => panel('board'))
  on('closeMap', back)
  on('controls', () => panel('help'))
  on('sound', () => {
    sound.wake()
    panel('sound')
  })
  on('closeHelp', back)
  on('closeSound', back)
  on('mute', mute)
  on('fullscreen', fullscreen)
  for (const key of ['music', 'fx'] as const) {
    const slider = get(key) as HTMLInputElement
    slider.addEventListener('input', () => {
      sound.setVolume(key, slider.valueAsNumber / 100)
      updateSound()
    })
  }
  get('overlay').addEventListener('click', (e) => {
    if (e.target === get('overlay') && page !== 'done') back()
  })
  updateSound()

  show('title')
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
    const k = e.code
    if (k === 'Escape') {
      e.preventDefault()
      back()
      return
    }
    if (e.target instanceof HTMLInputElement) return
    if (
      (k === 'Space' || k === 'Enter') &&
      (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
    )
      return
    if (page === 'board' && k === 'KeyT') {
      back()
      return
    }
    if (k === 'KeyM') {
      mute()
      return
    }
    if (k === 'KeyF') {
      void fullscreen()
      return
    }
    if (page === 'destinations') {
      const selected = liftButtons.indexOf(document.activeElement?.id || '')
      const move = ['ArrowDown', 'ArrowRight'].includes(k)
        ? 1
        : ['ArrowUp', 'ArrowLeft'].includes(k)
          ? -1
          : 0
      if (move) {
        e.preventDefault()
        get(liftButtons[(selected + move + liftButtons.length) % liftButtons.length]).focus()
      }
      return
    }
    if (page === 'help' || page === 'sound' || page === 'board' || page === 'done') return
    if (k === 'Backspace' && game.phase === 'run') {
      e.preventDefault()
      recover()
      return
    }
    if (k === 'KeyR') {
      start()
      return
    }
    if (page === 'paused') {
      if (k === 'KeyP' || k === 'Space' || k === 'Enter') resume()
      return
    }
    if (atStart()) {
      if (['Space', 'Enter', 'KeyW', 'ArrowUp'].includes(k)) {
        e.preventDefault()
        start()
        if (k !== 'Space') input.press(k)
      }
      return
    }
    if (
      page === 'plaza' &&
      game.rest &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
        k,
      )
    ) {
      game.toggleSeat()
    }
    if (k === 'KeyP') {
      pause()
      return
    }
    if (page === 'cafe' && k === 'Space') {
      e.preventDefault()
      game.drink()
      return
    }
    if (page === 'run' && game.nearMidstation && (k === 'KeyE' || k === 'Enter')) {
      e.preventDefault()
      stopAtMidstation()
      return
    }
    if (k === 'KeyE') {
      if (page === 'station') keepSkiing()
      else boots()
      return
    }
    if (k === 'KeyK' && page === 'plaza') {
      game.photograph()
      return
    }
    if (k === 'KeyC') {
      game.chase.wide = !game.chase.wide
      return
    }
    if (k === 'KeyH') {
      body.classList.toggle('clean')
      return
    }
    if (k === 'KeyT') {
      panel('board')
      return
    }
    if (k === 'Enter') {
      e.preventDefault()
      act()
      return
    }
    if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault()
    if (page === 'run' || approach()) input.press(k)
  })
  addEventListener('pointermove', () => {
    lastPointer = performance.now()
    body.classList.remove('quiet')
  })
  addEventListener('blur', () => {
    pause()
    input.clear()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause()
      sound.sleep()
    } else {
      last = performance.now()
      dirty = true
    }
  })
  addEventListener('resize', () => {
    game.resize()
    dirty = true
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    pause()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    dirty = true
  })

  function frame(now: number) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    const raw = (now - last) * 0.001,
      idle = atStart()
    const looking = idle && (game.chase.orbit.active || game.chase.zooming)
    const moving = idle && (looking || !game.chase.reduced)
    if (!dirty && !looking && !playing() && raw < (moving ? 0.032 : 0.1)) return
    last = now
    const dt = Math.max(0, Math.min(0.083, raw))
    if (playing()) {
      if (
        page === 'run' &&
        !game.chase.orbit.holding &&
        now - lastPointer > 2200 &&
        !body.classList.contains('quiet')
      )
        body.classList.add('quiet')
      if (page === game.phase) game.advance(dt, input)
      if (page !== game.phase) {
        if (page === 'run' && game.phase === 'arrival' && game.last) {
          const lap = game.last,
            key = 'best.' + lap.key
          const old = best.get(lap.key) ?? read(key, Infinity)
          if (lap.seconds < old) save(key, lap.seconds)
          best.set(lap.key, Math.min(old, lap.seconds))
        }
        show(game.phase)
      }
      if (page === 'run') {
        const hideStop = !game.nearMidstation
        if (midStop.hidden !== hideStop) midStop.hidden = hideStop
        const km = String(skiSpeed(game.player.speed))
        if (speed.textContent !== km) speed.textContent = km
        progress.style.setProperty('--progress', 100 * progressAt(game.player.s, game.origin) + '%')
        const jump = game.lastLanding >= game.lastFlag
        const showStat = game.player.elapsed - Math.max(game.lastLanding, game.lastFlag) < 1.5
        if (showStat) {
          const label = jump
            ? game.jumpMetres + ' m jump'
            : game.gateCount + ' / ' + game.gateTotal + ' gates'
          if (tally.textContent !== label) tally.textContent = label
        }
        tally.classList.toggle('passed', showStat)
      }
      if (page === 'plaza' || page === 'cafe') actionLabel()
      if (page === 'ride') {
        const t = game.clock
        const { crossing, approach, duration } = game.trip
        get('shade').style.opacity = String(
          1 - smooth(0, 0.255, Math.min(Math.abs(t - crossing), Math.abs(t - approach), duration - t)),
        )
      }
    }
    sound.update(
      game.subject,
      playing() ? 'active' : idle || page === 'sound' ? 'summit' : 'pause',
      game.phase,
      game.clock,
      game.lastFlag,
      game.sip,
      game.trip,
    )
    if (dirty || playing() || moving) {
      game.draw(playing() || idle ? dt : 0)
      dirty = false
    }
  }
  if (import.meta.env.DEV && location.search.includes('inspect')) {
    Object.assign(window, {
      alps: {
        game,
        sound,
        get page() {
          return page
        },
      },
    })
  }
  requestAnimationFrame(frame)
}
async function init() {
  if (!canvas.getContext('webgl2', contextOptions))
    throw new Error('WebGL 2 is unavailable. Enable hardware acceleration or try a different browser.')
  const range = await new TextureLoader().loadAsync(mobile ? './range-mobile.webp' : './range.webp')
  play(new Game(canvas, range))
}
init().catch((e) => {
  console.error(e)
  get('loadLine').style.display = 'none'
  get('error').textContent =
    e instanceof Error && e.message.startsWith('WebGL 2')
      ? e.message
      : 'The mountain could not load. Check the connection and reload.'
})
