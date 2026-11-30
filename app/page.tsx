import Calendar from "./components/Calendar";

export default function Home() {
  return (
    <main>
      <img src="/disco-ball.svg" alt="Disco Ball" width={100} height={100}/>
      <h1>PartyHub</h1>
      <p>Calendar of LGBTQ+ friendly and techno events in London and the UK.</p>
      <Calendar />
    </main>
  );
}
