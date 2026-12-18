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
        <div className="title-row mr-10">
          <span className="title-icon mr-5" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </span>
          <h1 classname="mr-5">Task Manager</h1>
        </div>
        <p className="app-subtitle">
          <span className="subtitle-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
              <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
              <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
              <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
            </svg>
          </span>
          <span>Modern DevOps Project v2.0</span>
        </p>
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
