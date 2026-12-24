export interface GameProps {
  /** Side of the square the picture is drawn in. */
  size: number;
  /** Called once, when the game has shown its point. */
  onPlayed(): void;
}
