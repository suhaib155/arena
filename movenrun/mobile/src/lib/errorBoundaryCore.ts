import { Component, type ReactNode } from "react";

interface Props {
  children?: ReactNode;
  /** Builds the fallback screen. `reset` clears the error and tries the children again. */
  renderFallback: (reset: () => void) => ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Catches errors thrown while rendering the tree below it.
 *
 * Nothing leaves the device: the error is not sent anywhere, its message and
 * stack are never shown, and it is written to the development console only.
 */
export class ErrorBoundaryCore extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    if (__DEV__) console.error(error);
  }

  reset = (): void => {
    this.setState({ failed: false });
  };

  render(): ReactNode {
    return this.state.failed ? this.props.renderFallback(this.reset) : this.props.children;
  }
}
