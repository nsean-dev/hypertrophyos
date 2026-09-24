// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { newBoutDraft, type BoutDraft } from '../../lib/groupedSet'
import GroupedSetDraftEditor from './GroupedSetDraftEditor'

function draft(type: 'drop' | 'myo', reps: number, weight: string): BoutDraft {
  return { ...newBoutDraft(type, weight), reps: String(reps) }
}

describe('GroupedSetDraftEditor', () => {
  it('adds, removes, and edits drafts while preserving the empty-list fallback', async () => {
    const user = userEvent.setup()
    const changes: BoutDraft[][] = []

    function Harness() {
      const [drafts, setDrafts] = useState([
        draft('myo', 4, '60'),
        draft('myo', 3, '55'),
      ])

      const onChange = (next: BoutDraft[]) => {
        changes.push(next)
        setDrafts(next)
      }

      return (
        <GroupedSetDraftEditor
          type="myo"
          drafts={drafts}
          onChange={onChange}
          units="kg"
          parentWeight="80"
        />
      )
    }

    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Add draft bout' }))
    expect(changes.at(-1)).toHaveLength(3)
    expect(changes.at(-1)?.[2]).toEqual(expect.objectContaining({ weight: '55', restSeconds: '15' }))

    await user.click(screen.getByRole('button', { name: 'Remove draft bout 1' }))
    await user.clear(screen.getByLabelText('Reps for new set bout 2'))
    await user.type(screen.getByLabelText('Reps for new set bout 2'), '6')
    expect(changes.at(-1)?.map(({ reps }) => reps)).toEqual(['3', '6'])
    await user.click(screen.getByLabelText('Failure for new set bout 2'))
    expect(changes.at(-1)?.[1]).toEqual(expect.objectContaining({ reps: '6', hitFailure: true }))

    await user.click(screen.getByRole('button', { name: 'Remove draft bout 1' }))
    await user.click(screen.getByRole('button', { name: 'Remove draft bout 1' }))
    expect(screen.getByText('Add at least one follow-on bout.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add draft bout' }))
    expect(changes.at(-1)).toEqual([
      expect.objectContaining({ weight: '80', restSeconds: '15', reps: '' }),
    ])
  })
})
