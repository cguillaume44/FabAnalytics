const CIJI_GAMES_URL = 'https://www.cijigames.com/';

const STRIPE_BUY_BUTTON_ID = 'buy_btn_1T3bkr5ojw168pijO3paxtM9';
const STRIPE_PUBLISHABLE_KEY =
  'pk_live_51SRVYC5ojw168pijiJ4mMqJPxLbzcFoY4hvFt802LyOnmcR4Blr1JfmwFc0EbKZKKOlWcc7y8CbrRkANvH8ucXF400Kh5MkeLK';

export default function Footer() {
  return (
    <footer className="app-footer">
      <div className="app-footer-inner">
        <a
          href={CIJI_GAMES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="app-footer-link"
        >
          Powered by Ciji Games
        </a>
        <div className="app-footer-stripe">
          <stripe-buy-button
            buy-button-id={STRIPE_BUY_BUTTON_ID}
            publishable-key={STRIPE_PUBLISHABLE_KEY}
          />
        </div>
      </div>
    </footer>
  );
}
