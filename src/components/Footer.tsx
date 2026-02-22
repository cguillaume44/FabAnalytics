const CIJI_GAMES_URL = 'https://www.cijigames.com/';

export default function Footer() {
  return (
    <footer className="app-footer">
      <a
        href={CIJI_GAMES_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="app-footer-link"
      >
        Powered by Ciji Games
      </a>
    </footer>
  );
}
