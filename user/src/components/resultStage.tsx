import type {ComponentProps} from 'react';
import RoundResultOverlay from './roundResultOverlay';

type OverlayProps = ComponentProps<typeof RoundResultOverlay>;

// A result is on screen for 26 seconds: the dice stage (always mounted behind this) plays the drop and reveal for
// the first ten, holds the settled dice for six, then the win/lose curtain covers it for the last ten. `countdown` counts down to the next round.
export const CURTAIN_SECONDS = 10;

export default function ResultStage(props: OverlayProps) {
  const {results, roundNumber, countdown, ...overlay} = props;
  const refunded = results.includes('refund');
  const ready = refunded || results.length === 3;
  if (!ready || (!refunded && countdown > CURTAIN_SECONDS)) return null;
  return <RoundResultOverlay results={results} roundNumber={roundNumber} countdown={countdown} {...overlay}/>;
}
