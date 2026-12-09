import HomeGameLobby from "@/components/home/HomeGameLobby";
import { fetchHomeLobbyData } from "@/lib/home-lobby-data";

export default async function HomePage() {
  const lobbyData = await fetchHomeLobbyData();
  return <HomeGameLobby data={lobbyData} />;
}
