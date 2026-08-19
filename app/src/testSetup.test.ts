import { describe, expect, it } from 'vitest'

/*
 * Guards the repair in testSetup.ts. Without it, Node 25's built-in but unconfigured Web Storage
 * leaves `localStorage` as a bare object and every storage-touching test fails with a message that
 * blames the test instead of the runtime.
 */
describe('test environment storage', () => {
  it('exposes a working localStorage', () => {
    expect(typeof localStorage.setItem).toBe('function')
    localStorage.setItem('hos.probe', 'value')
    expect(localStorage.getItem('hos.probe')).toBe('value')
    localStorage.removeItem('hos.probe')
    expect(localStorage.getItem('hos.probe')).toBeNull()
  })

  it('exposes a working sessionStorage', () => {
    expect(typeof sessionStorage.setItem).toBe('function')
    sessionStorage.setItem('hos.probe', 'value')
    expect(sessionStorage.getItem('hos.probe')).toBe('value')
  })

  it('reports length and clears', () => {
    localStorage.clear()
    localStorage.setItem('a', '1')
    localStorage.setItem('b', '2')
    expect(localStorage.length).toBe(2)
    localStorage.clear()
    expect(localStorage.length).toBe(0)
  })
})
