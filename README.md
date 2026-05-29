# Todo Application

A full-stack CRUD To-Do application built with **HTML**, **CSS**, **Node.js (Express)**, and **PostgreSQL**. Includes Docker and Kubernetes configurations for containerized deployment and horizontal scaling.

## Features

- **Create** — Add tasks with title and optional description
- **Read** — View all tasks with filtering (All / Active / Completed)
- **Update** — Edit tasks or toggle completion status
- **Delete** — Remove tasks with confirmation
- **Health checks** — `/health` endpoint for load balancers and orchestrators
- **Production-ready** — Connection pooling, graceful shutdown, database retry on startup

## Tech Stack

| Layer      | Technology        |
|------------|-------------------|
| Frontend   | HTML, CSS, JavaScript |
| Backend    | Node.js, Express  |
| Database   | PostgreSQL 16     |
| Container  | Docker            |
| Orchestration | Kubernetes   |

## Project Structure

```
.
├── public/
│   ├── index.html          # Frontend UI
│   ├── css/style.css       # Styles
│   └── js/app.js           # Client-side CRUD logic
├── k8s/
│   └── deployment.yaml     # Kubernetes manifests
├── server.js               # Express API + static files
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

## API Endpoints

| Method | Endpoint         | Description        |
|--------|------------------|--------------------|
| GET    | `/api/todos`     | List all todos     |
| GET    | `/api/todos/:id` | Get one todo       |
| POST   | `/api/todos`     | Create a todo      |
| PUT    | `/api/todos/:id` | Update a todo      |
| DELETE | `/api/todos/:id` | Delete a todo      |
| GET    | `/health`        | Health check       |

## Local Development

### Prerequisites

- Node.js 18+
- PostgreSQL 16 (or use Docker Compose for the database only)

### Setup

```bash
# Install dependencies
npm install

# Copy environment file and adjust if needed
cp .env.example .env

# Start PostgreSQL (if not running locally), then:
npm start
```

Open [http://localhost:3000](http://localhost:3000).

---

## Deploy with Docker

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) 20.10+
- [Docker Compose](https://docs.docker.com/compose/install/) v2+

### Quick Start

```bash
# Build and start app + PostgreSQL
docker compose up --build -d

# View logs
docker compose logs -f app

# Stop services
docker compose down

# Stop and remove database volume
docker compose down -v
```

The app is available at [http://localhost:3000](http://localhost:3000).

### Build Image Only

```bash
docker build -t todo-app:latest .
```

### Run with External Database

```bash
docker run -d \
  --name todo-app \
  -p 3000:3000 \
  -e DB_HOST=your-db-host \
  -e DB_PORT=5432 \
  -e DB_NAME=todoapp \
  -e DB_USER=todo \
  -e DB_PASSWORD=your-password \
  todo-app:latest
```

### Environment Variables

| Variable       | Default     | Description              |
|----------------|-------------|--------------------------|
| `PORT`         | `3000`      | HTTP server port         |
| `DB_HOST`      | `localhost` | PostgreSQL host          |
| `DB_PORT`      | `5432`      | PostgreSQL port          |
| `DB_NAME`      | `todoapp`   | Database name            |
| `DB_USER`      | `todo`      | Database user            |
| `DB_PASSWORD`  | `todo`      | Database password        |
| `DB_POOL_MAX`  | `10`        | Max connection pool size |

---

## Deploy with Kubernetes

The manifests in `k8s/deployment.yaml` deploy a scalable stack:

- **PostgreSQL** — Single replica with persistent storage
- **Todo App** — 3 replicas by default with rolling updates
- **LoadBalancer Service** — Exposes the app on port 80
- **HorizontalPodAutoscaler** — Scales from 2 to 10 pods based on CPU/memory

### Prerequisites

- Kubernetes cluster (minikube, kind, EKS, GKE, AKS, etc.)
- `kubectl` configured for your cluster
- Metrics Server installed (required for HPA)

```bash
# minikube example — enable metrics
minikube addons enable metrics-server
```

### Step 1: Build and Load the Docker Image

**minikube:**

```bash
eval $(minikube docker-env)
docker build -t todo-app:latest .
```

**kind:**

```bash
docker build -t todo-app:latest .
kind load docker-image todo-app:latest
```

**Cloud registry (EKS/GKE/AKS):**

```bash
docker build -t your-registry/todo-app:latest .
docker push your-registry/todo-app:latest
# Update image in k8s/deployment.yaml to your-registry/todo-app:latest
```

### Step 2: Update Secrets (Production)

Edit `k8s/deployment.yaml` and change `POSTGRES_PASSWORD` in the `postgres-secret` before applying:

```yaml
stringData:
  POSTGRES_PASSWORD: your-secure-password-here
```

For production, prefer sealed secrets or your cloud provider's secret manager.

### Step 3: Apply Manifests

```bash
kubectl apply -f k8s/deployment.yaml
```

### Step 4: Verify Deployment

```bash
# Check pods
kubectl get pods -n todo-app

# Check services
kubectl get svc -n todo-app

# Watch HPA scaling
kubectl get hpa -n todo-app -w
```

### Step 5: Access the Application

**LoadBalancer (cloud):**

```bash
kubectl get svc todo-app -n todo-app
# Use EXTERNAL-IP from output
```

**minikube:**

```bash
minikube service todo-app -n todo-app
```

**Port forward (any cluster):**

```bash
kubectl port-forward svc/todo-app 8080:80 -n todo-app
# Open http://localhost:8080
```

### Scaling

The HPA automatically scales pods between 2 and 10 based on CPU (70%) and memory (80%) utilization.

Manual scaling:

```bash
kubectl scale deployment todo-app --replicas=5 -n todo-app
```

Adjust HPA limits in `k8s/deployment.yaml`:

```yaml
minReplicas: 2
maxReplicas: 20
```

### Cleanup

```bash
kubectl delete -f k8s/deployment.yaml
```

---

## Architecture (Kubernetes)

```
                    ┌─────────────────┐
                    │  LoadBalancer   │
                    │   (port 80)     │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              │              │              │
        ┌─────▼─────┐  ┌─────▼─────┐  ┌─────▼─────┐
        │ todo-app  │  │ todo-app  │  │ todo-app  │  ← HPA scales 2–10
        │  pod #1   │  │  pod #2   │  │  pod #3   │
        └─────┬─────┘  └─────┬─────┘  └─────┬─────┘
              │              │              │
              └──────────────┼──────────────┘
                             │
                    ┌────────▼────────┐
                    │   PostgreSQL    │
                    │  (Stateful PVC) │
                    └─────────────────┘
```

All app pods share the same PostgreSQL instance. For high-availability database setups in production, consider managed PostgreSQL (RDS, Cloud SQL, Azure Database) and point `DB_HOST` to that service instead of the in-cluster Postgres deployment.

## License

MIT
