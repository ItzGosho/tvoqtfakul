import { Component, type ReactNode } from 'react';
import { Empty } from '../components/ui';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="main-container">
        <Empty title="Не успяхме да покажем страницата">
          <p>Презареди, за да опиташ отново.</p>
          <button className="primary" onClick={() => window.location.reload()}>
            Презареди
          </button>
        </Empty>
      </main>
    ) : (
      this.props.children
    );
  }
}
