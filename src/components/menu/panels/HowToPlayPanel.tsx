/**
 * @module HowToPlayPanel
 * The rules in brief, and every way to play them.
 */

const KEYS: [string, string][] = [
  ['Arrow keys', 'Move between piles and cards'],
  ['Home / End', 'First or last pile in the row'],
  ['Enter or Space', 'Pick up, place, or draw'],
  ['Escape', 'Put the card back'],
  ['F', 'Send the card to its foundation'],
  ['D', 'Draw, or turn the waste over'],
  ['U or Ctrl+Z', 'Undo'],
  ['H', 'Hint'],
  ['S', 'Hear the score, time and piles'],
  ['?', 'Open this page'],
]

export function HowToPlayPanel() {
  return (
    <div className="menu-prose">
      <h3>Goal</h3>
      <p>Move all 52 cards to the four foundations, one suit each, from Ace up to King.</p>

      <h3>Moves</h3>
      <ul>
        <li>In the columns, build down in alternating colors: a red 6 goes on a black 7.</li>
        <li>You can move a card together with all the cards on top of it.</li>
        <li>Only a King can go in an empty column.</li>
        <li>Uncovering a face-down card turns it over.</li>
        <li>Tap the stock for more cards. When it is empty, tap it again to go through the waste once more.</li>
      </ul>

      <h3>Touch and mouse</h3>
      <ul>
        <li>Drag cards where you want them.</li>
        <li>Or tap a card: it goes to a foundation if it fits. If not, it is picked up, and your next tap places it.</li>
        <li>You can change how taps work under Options.</li>
      </ul>

      <h3>Keyboard</h3>
      <p>Press Tab until a card is outlined, then:</p>
      <table>
        <thead className="sr-only"><tr><th scope="col">Key</th><th scope="col">What it does</th></tr></thead>
        <tbody>
          {KEYS.map(([key, action]) => (
            <tr key={key}><th scope="row">{key}</th><td>{action}</td></tr>
          ))}
        </tbody>
      </table>

      <h3>Not every deal can be won</h3>
      <p>
        If you get stuck, ask for a hint, undo a few moves, or restart the deal. The game tells you
        when nothing you can see leads any further. Already moved on? New game in this menu can bring
        back the deal you played before.
      </p>
    </div>
  )
}
