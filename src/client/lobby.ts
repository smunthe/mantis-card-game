type DemoResponse = {
  heading: string;
  message: string;
  nextSteps: string[];
};

const loadDemoButton = document.querySelector<HTMLButtonElement>("[data-load-demo]");
const demoMount = document.querySelector<HTMLElement>("[data-demo-mount]");
const demoTemplate = document.querySelector<HTMLTemplateElement>("#demo-card-template");

type Lobby = {
  id: number;
  status: string;
  player_count: number;
};

const createButton = document.querySelector<HTMLButtonElement>("#create-lobby-btn");
const loadButton = document.querySelector<HTMLButtonElement>("#load-lobbies-btn");
const output = document.querySelector<HTMLDivElement>("#output");
const statusMessage = document.querySelector<HTMLElement>("#status-message");
const template = document.querySelector<HTMLTemplateElement>("#lobby-template");

const isLobbyArray = (value: unknown): value is Lobby[] => {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      if (typeof item !== "object" || item === null) {
        return false;
      }

      const lobby = item as Lobby;
      return (
        typeof lobby.id === "number" &&
        typeof lobby.status === "string" &&
        typeof lobby.player_count === "number"
      );
    })
  );
};

const renderDemoCard = (payload: DemoResponse): void => {
  if (!demoMount || !demoTemplate) {
    return;
  }

  const cardFragment = demoTemplate.content.cloneNode(true) as DocumentFragment;
  const title = cardFragment.querySelector<HTMLElement>("[data-field='title']");
  const message = cardFragment.querySelector<HTMLElement>("[data-field='message']");
  const stepsList = cardFragment.querySelector<HTMLUListElement>("[data-field='steps']");

  if (!title || !message || !stepsList) {
    return;
  }

  title.textContent = payload.heading;
  message.textContent = payload.message;

  payload.nextSteps.forEach((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    stepsList.appendChild(item);
  });

  demoMount.replaceChildren(cardFragment);
};

const loadDemoCard = async (): Promise<void> => {
  if (!loadDemoButton) {
    return;
  }

  loadDemoButton.disabled = true;
  loadDemoButton.textContent = "Loading...";

  try {
    const response = await fetch("/api/demo-card");

    if (!response.ok) {
      throw new Error("Could not load demo data.");
    }

    const payload = (await response.json()) as DemoResponse;
    renderDemoCard(payload);
  } catch (error) {
    if (demoMount) {
      demoMount.textContent = "Demo request failed. Check the server console and try again.";
    }
    console.error(error);
  } finally {
    loadDemoButton.disabled = false;
    loadDemoButton.textContent = "Load Client Demo";
  }
};

const renderEmptyState = (): void => {
  if (!output) {
    return;
  }

  const emptyMessage = document.createElement("p");
  emptyMessage.textContent = "No lobbies are available to join yet.";
  output.replaceChildren(emptyMessage);
};

async function loadLobbies(): Promise<void> {
  if (!output || !template) {
    return;
  }

  const response = await fetch("/api/lobby");

  if (!response.ok) {
    throw new Error(`Failed to load lobbies: ${response.statusText}`);
  }
  const data: unknown = await response.json();

  if (!isLobbyArray(data)) {
    throw new Error("Invalid lobby data format received from server");
  }
  const lobbies = data;

  output.replaceChildren();

  if (lobbies.length === 0) {
    renderEmptyState();
    return;
  }

  for (const lobby of lobbies) {
    const clone = template.content.cloneNode(true) as DocumentFragment;
    const name = clone.querySelector<HTMLElement>(".lobby-name");
    const status = clone.querySelector<HTMLElement>(".lobby-status");
    const playerCount = clone.querySelector<HTMLElement>(".lobby-player-count");

    if (!name || !status || !playerCount) {
      throw new Error("Template structure is incorrect");
    }

    name.textContent = `Lobby #${String(lobby.id)}`;
    status.textContent = `Status: ${lobby.status}`;
    playerCount.textContent = `Players in Lobby: ${String(lobby.player_count)}`;

    const card = clone.querySelector<HTMLElement>(".lobby-card");

    card?.addEventListener("click", () => {
      void (async (): Promise<void> => {
        try {
          if (statusMessage) {
            statusMessage.textContent = `Joining Lobby #${String(lobby.id)}...`;
          }

          const response = await fetch(`/api/lobby/${String(lobby.id)}/join`, {
            method: "POST",
          });

          if (!response.ok) {
            const body = (await response.json()) as { error?: string };
            throw new Error(body.error ?? "Failed to join lobby.");
          }

          window.location.href = `/game/${String(lobby.id)}`;
        } catch (error: unknown) {
          console.error("Error joining lobby:", error);

          if (statusMessage) {
            statusMessage.textContent = "Could not join lobby.";
          }
        }
      })();
    });

    output.appendChild(clone);
  }
}

loadDemoButton?.addEventListener("click", () => {
  void loadDemoCard();
});

loadButton?.addEventListener("click", () => {
  void loadLobbies().catch((error: unknown) => {
    console.error("Error loading lobbies:", error);

    if (statusMessage) {
      statusMessage.textContent = "Could not load lobbies. Make sure migrations are up to date.";
    }
  });
});

createButton?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    if (!statusMessage) {
      return;
    }

    statusMessage.textContent = "Creating lobby...";

    try {
      const response = await fetch("/api/lobby/create", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`Failed to create lobby: ${response.statusText}`);
      }

      const body = (await response.json()) as {
        match: {
          id: number;
        };
      };

      statusMessage.textContent = "Lobby created successfully.";
      window.location.href = `/game/${String(body.match.id)}`;
    } catch (error: unknown) {
      console.error("Error creating lobby:", error);
      statusMessage.textContent = "Could not create lobby.";
    }
  })();
});

function connectSSE(): void {
  const eventSource = new EventSource("/api/sse?channel=lobby");

  eventSource.addEventListener("lobby-updated", (): void => {
    loadLobbies().catch((error: unknown) => {
      console.error("Error reloading lobbies after SSE event:", error);
    });
  });

  eventSource.onerror = (): void => {
    eventSource.close();
    setTimeout(connectSSE, 3000);
  };
}

connectSSE();

void loadLobbies().catch((error: unknown) => {
  if (statusMessage) {
    statusMessage.textContent = "Loading lobbies...";
  }
  console.error("Error loading lobbies on page load:", error);
});
