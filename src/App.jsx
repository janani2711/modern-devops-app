import { useEffect, useState } from 'react'
import './App.css'

const STORAGE_KEY = 'modern-cicd-task-manager-tasks'

function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return []
    const parsed = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function App() {
  const [taskInput, setTaskInput] = useState('')
  const [tasks, setTasks] = useState(loadTasks)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [tasks])

  const handleAddTask = (event) => {
    event.preventDefault()
    const trimmed = taskInput.trim()

    if (!trimmed) {
      setError('Please enter a non-empty task.')
      return
    }

    const newTask = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now(),
      title: trimmed,
      completed: false,
    }

    setTasks((prevTasks) => [...prevTasks, newTask])
    setTaskInput('')
    setError('')
  }

  const handleToggleTask = (id) => {
    setTasks((prevTasks) =>
      prevTasks.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task,
      ),
    )
  }

  const handleDeleteTask = (id) => {
    setTasks((prevTasks) => prevTasks.filter((task) => task.id !== id))
  }

  const totalCount = tasks.length
  const completedCount = tasks.filter((task) => task.completed).length
  const pendingCount = totalCount - completedCount

  return (
    <main className="app-container">
      <header className="app-header">
        <h1>Task Manager</h1>
        <p className="app-subtitle">Modern DevOps Project — v1.0</p>
      </header>

      <form className="task-form" onSubmit={handleAddTask} noValidate>
        <input
          type="text"
          className="task-input"
          placeholder="Enter a task..."
          aria-label="Task title"
          value={taskInput}
          onChange={(e) => {
            setTaskInput(e.target.value)
            if (error) setError('')
          }}
        />
        <button type="submit" className="add-button">
          Add Task
        </button>
      </form>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {tasks.length === 0 ? (
        <p className="empty-state">No tasks yet. Add a task above to get started.</p>
      ) : (
        <ul className="task-list" aria-label="Task list">
          {tasks.map((task) => (
            <li
              key={task.id}
              className={`task-item${task.completed ? ' completed' : ''}`}
            >
              <label className="task-toggle">
                <input
                  type="checkbox"
                  className="task-checkbox"
                  checked={task.completed}
                  onChange={() => handleToggleTask(task.id)}
                />
                <span className="task-title">{task.title}</span>
              </label>
              <button
                type="button"
                className="delete-button"
                onClick={() => handleDeleteTask(task.id)}
                aria-label={`Delete ${task.title}`}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="stats-grid" aria-label="Task summary">
        <div className="stat-card">
          <span className="stat-value" data-testid="total-count">
            {totalCount}
          </span>
          <span className="stat-label">Total</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" data-testid="completed-count">
            {completedCount}
          </span>
          <span className="stat-label">Completed</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" data-testid="pending-count">
            {pendingCount}
          </span>
          <span className="stat-label">Pending</span>
        </div>
      </section>
    </main>
  )
}

export default App
