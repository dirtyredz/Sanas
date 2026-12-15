import { OverlayButton } from '../controls/OverlayButton'
export function SteeringChip({
  instruction,
}: {
  instruction: { text: string; clear: () => void } | null
}) {
  if (!instruction) return null
  return (
    <OverlayButton
      className="steering-chip"
      size="sm"
      aria-label={'Clear steering: ' + instruction.text}
      onClick={instruction.clear}
    >
      Steering <strong>{instruction.text}</strong> ×
    </OverlayButton>
  )
}
