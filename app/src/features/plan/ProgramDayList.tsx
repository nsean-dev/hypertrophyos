import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
addProgramDay,
addProgramDayFromTemplate,
addProgramRestDay,deleteProgramDay,duplicateProgramDay,listProgramDaySummaries,listTemplateSummaries,moveProgramDay,renameProgramDay,setProgramDayRestStatus
} from '../../db/operations'
import { surface } from '../../ui/errors'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { ChevronDownIcon,ChevronUpIcon,TrashIcon } from '../../ui/icons'
import type {
PlanConfig,Program
} from '../../types'
import { ProgramDayEditor } from './ProgramDayEditor'
import { ProgramMuscleSetSummary } from './ProgramMuscleSetSummary'

export function ProgramDayList({ program, plan }: { program: Program; plan: PlanConfig }) {
  const programId = program.id
  const [busyDay, setBusyDay] = useState<string | null>(null)
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [newDayName, setNewDayName] = useState('')
  const [expandedDayId, setExpandedDayId] = useState<string | null>(null)
  const days = useLiveQuery(() => listProgramDaySummaries(programId), [programId])
  const templates = useLiveQuery(() => listTemplateSummaries(), [])

  async function moveDay(templateId: string, direction: -1 | 1) {
    if (busyDay) return
    setBusyDay(`move:${templateId}`)
    try {
      await surface(
        moveProgramDay(programId, templateId, direction),
        'Could not move program day',
        () => moveProgramDay(programId, templateId, direction),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function copyDay(templateId: string) {
    if (busyDay) return
    setBusyDay(`copy:${templateId}`)
    try {
      await surface(
        duplicateProgramDay(programId, templateId),
        'Could not duplicate program day',
        () => duplicateProgramDay(programId, templateId),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function renameDay(templateId: string, current: string) {
    if (busyDay) return
    const next = prompt('Rename program day', current)
    if (next == null) return
    setBusyDay(`rename:${templateId}`)
    try {
      await surface(
        renameProgramDay(programId, templateId, next),
        'Could not rename program day',
        () => renameProgramDay(programId, templateId, next),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function addDay() {
    if (busyDay || !selectedTemplateId) return
    setBusyDay(`add:${selectedTemplateId}`)
    try {
      await surface(
        addProgramDayFromTemplate(programId, selectedTemplateId),
        'Could not add program day',
        () => addProgramDayFromTemplate(programId, selectedTemplateId),
      )
      setSelectedTemplateId('')
    } finally {
      setBusyDay(null)
    }
  }

  async function addBlankDay() {
    if (busyDay) return
    setBusyDay('add-blank')
    try {
      await surface(
        addProgramDay(programId, newDayName),
        'Could not add blank program day',
        () => addProgramDay(programId, newDayName),
      )
      setNewDayName('')
    } finally {
      setBusyDay(null)
    }
  }

  async function addRestDay() {
    if (busyDay) return
    setBusyDay('add-rest')
    try {
      await surface(
        addProgramRestDay(programId, newDayName || 'Rest day'),
        'Could not add rest day',
        () => addProgramRestDay(programId, newDayName || 'Rest day'),
      )
      setNewDayName('')
    } finally {
      setBusyDay(null)
    }
  }

  async function toggleRestDay(templateId: string, isRestDay: boolean) {
    if (busyDay) return
    setBusyDay(`rest:${templateId}`)
    try {
      await surface(
        setProgramDayRestStatus(programId, templateId, !isRestDay),
        isRestDay ? 'Could not mark program day as training' : 'Could not mark program day as rest',
        () => setProgramDayRestStatus(programId, templateId, !isRestDay),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function removeDay(templateId: string, dayLabel: string) {
    if (busyDay || !confirm(`Delete day "${dayLabel}" from this program? Existing workouts and logs will be kept.`)) return
    setBusyDay(`delete:${templateId}`)
    try {
      await surface(
        deleteProgramDay(programId, templateId),
        'Could not delete program day',
        () => deleteProgramDay(programId, templateId),
      )
    } finally {
      setBusyDay(null)
    }
  }

  if (days === undefined) {
    return <LoadingState label="Loading program days" variant="skeleton" className="mt-3 border-0 bg-transparent p-0" />
  }
  const templateList = templates ?? []
  const addableTemplateList = templateList.filter(({ exerciseCount }) => exerciseCount > 0)

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-ink/[0.07] pt-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={newDayName}
          onChange={(e) => setNewDayName(e.target.value)}
          placeholder={`Day ${days.length + 1}`}
          aria-label="New program day name"
          disabled={busyDay != null}
          className="min-h-11 flex-1 rounded-sm bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
        />
        <Button
          type="button"
          variant="primary"
          size="sm"
          radius="md"
          onClick={() => void addBlankDay()}
          disabled={busyDay != null}
        >
          {busyDay === 'add-blank' ? 'Adding...' : 'Add blank day'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          radius="md"
          onClick={() => void addRestDay()}
          disabled={busyDay != null}
        >
          {busyDay === 'add-rest' ? 'Adding...' : 'Add rest day'}
        </Button>
      </div>
      {templates === undefined ? (
        <LoadingState label="Loading saved workouts" variant="skeleton" className="border-0 bg-transparent p-0" />
      ) : addableTemplateList.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            aria-label="Saved workout to add as program day"
            className="min-h-11 flex-1 rounded-sm bg-base-deep px-3 py-2 text-xs text-ink"
          >
            <option value="">Add saved workout</option>
            {addableTemplateList.map(({ template, exerciseCount }) => (
              <option key={template.id} value={template.id}>
                {template.name} ({exerciseCount})
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            radius="md"
            onClick={() => {
              void addDay()
            }}
            disabled={busyDay != null || !selectedTemplateId}
          >
            {busyDay?.startsWith('add:') ? 'Adding...' : 'Add day'}
          </Button>
        </div>
      ) : templateList.length > 0 ? (
        <p className="text-xs text-muted-deep">
          Saved workouts need at least one exercise before they can become a program day.
        </p>
      ) : null}
      {days.length === 0 ? (
        <EmptyState
          title="No days in this program"
          description="Add a blank day, rest day, or saved workout above to make this program startable."
        />
      ) : (
        <>
        <ProgramMuscleSetSummary program={program} days={days} />
        <ul className="flex flex-col gap-2">
          {days.map(({ template, exerciseCount }, index) => {
            const disabled = busyDay != null
            const dayLabel = `Day ${index + 1}: ${template.name}`
            return (
              <li
                key={template.id}
                className="flex flex-col gap-2 rounded-lg bg-base-deep px-3 py-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="min-w-0 wrap-break-word text-sm font-medium text-ink">
                      {dayLabel}
                    </p>
                    <p className="text-xs text-muted-deep">
                      {template.isRestDay === true
                        ? 'Explicit rest day · no workout created'
                        : `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      radius="md"
                      aria-expanded={expandedDayId === template.id}
                      aria-label={expandedDayId === template.id
                        ? `Close editor for ${dayLabel}`
                        : template.isRestDay === true
                          ? `View rest day for ${dayLabel}`
                          : `Edit exercises for ${dayLabel}`}
                      onClick={() => setExpandedDayId((current) => current === template.id ? null : template.id)}
                      disabled={disabled}
                    >
                      {expandedDayId === template.id
                        ? 'Close editor'
                        : template.isRestDay === true ? 'View rest day' : 'Edit exercises'}
                    </Button>
                    {(template.isRestDay === true || exerciseCount === 0) && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        radius="md"
                        aria-label={busyDay === `rest:${template.id}`
                          ? `Updating rest status for ${dayLabel}`
                          : template.isRestDay === true
                            ? `Mark training day for ${dayLabel}`
                            : `Mark rest day for ${dayLabel}`}
                        onClick={() => void toggleRestDay(template.id, template.isRestDay === true)}
                        disabled={disabled}
                      >
                        {busyDay === `rest:${template.id}`
                          ? 'Saving...'
                          : template.isRestDay === true ? 'Mark training day' : 'Mark rest day'}
                      </Button>
                    )}
                  {/* Icon-only actions keep 44px hit areas for touch use. */}
                  <button
                    type="button"
                    onClick={() => {
                      void moveDay(template.id, -1)
                    }}
                    disabled={disabled || index === 0}
                    aria-label={`Move ${dayLabel} up`}
                    title={`Move ${dayLabel} up`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-muted hover:text-ink disabled:opacity-30"
                  >
                    <ChevronUpIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void moveDay(template.id, 1)
                    }}
                    disabled={disabled || index === days.length - 1}
                    aria-label={`Move ${dayLabel} down`}
                    title={`Move ${dayLabel} down`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-muted hover:text-ink disabled:opacity-30"
                  >
                    <ChevronDownIcon className="h-4 w-4" />
                  </button>
                  <Button
                    variant="secondary"
                    size="xs"
                    radius="md"
                    aria-label={busyDay === `copy:${template.id}` ? `Duplicating ${dayLabel}` : `Duplicate ${dayLabel}`}
                    onClick={() => {
                      void copyDay(template.id)
                    }}
                    disabled={disabled}
                  >
                    {busyDay === `copy:${template.id}` ? 'Copying...' : 'Duplicate'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    radius="md"
                    aria-label={busyDay === `rename:${template.id}` ? `Renaming ${dayLabel}` : `Rename ${dayLabel}`}
                    onClick={() => {
                      void renameDay(template.id, template.name)
                    }}
                    disabled={disabled}
                  >
                    {busyDay === `rename:${template.id}` ? 'Renaming...' : 'Rename'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      void removeDay(template.id, dayLabel)
                    }}
                    disabled={disabled || days.length <= 1}
                    aria-label={`Delete ${dayLabel}`}
                    title={`Delete ${dayLabel}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-muted hover:text-danger disabled:opacity-30"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                  </div>
                </div>
                {expandedDayId === template.id && (
                  <ProgramDayEditor
                    program={program}
                    templateId={template.id}
                    plan={plan}
                    isRestDay={template.isRestDay === true}
                  />
                )}
              </li>
            )
          })}
        </ul>
        </>
      )}
    </div>
  )
}
