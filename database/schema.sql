CREATE DATABASE IF NOT EXISTS ai_fitness_trainer
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ai_fitness_trainer;

-- 1. Users (Authentication credentials)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. User Profiles (1-to-1 personal fitness metadata)
CREATE TABLE IF NOT EXISTS user_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  age INT UNSIGNED NULL,
  height_cm DECIMAL(5, 2) NULL,
  current_weight_kg DECIMAL(5, 2) NOT NULL,
  fitness_goal ENUM('weight_loss', 'muscle_gain', 'endurance', 'general_fitness')
    NOT NULL DEFAULT 'general_fitness',
  bio TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profile_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 3. Workouts (Completed workout records with client_session_id idempotency)
CREATE TABLE IF NOT EXISTS workouts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  client_session_id CHAR(36) NOT NULL UNIQUE,
  exercise_name ENUM('pushups', 'squats', 'lunges', 'bicep_curls', 'plank') NOT NULL,
  workout_mode ENUM('trainer', 'user') NOT NULL,
  workout_speed ENUM('low', 'medium', 'high') NULL,
  target_value INT UNSIGNED NULL,
  completed_reps INT UNSIGNED NOT NULL DEFAULT 0,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  estimated_calories DECIMAL(7, 2) NOT NULL DEFAULT 0.00,
  status ENUM('completed', 'stopped_early') NOT NULL DEFAULT 'completed',
  started_at DATETIME NOT NULL,
  completed_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workouts_user_completed (user_id, completed_at),
  INDEX idx_workouts_user_exercise (user_id, exercise_name),
  CONSTRAINT fk_workouts_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Workout Details (AI form metrics & User Mode voice audit log)
CREATE TABLE IF NOT EXISTS workout_details (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workout_id INT NOT NULL UNIQUE,
  posture_score DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
  posture_warnings_count INT UNSIGNED NOT NULL DEFAULT 0,
  feedback_summary JSON NULL,
  average_rep_duration_sec DECIMAL(5, 2) NULL,
  recognized_voice_counts JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_workout_details_workout
    FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. Weight History (Dated weight entries for progress charts)
CREATE TABLE IF NOT EXISTS weight_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  weight_kg DECIMAL(5, 2) NOT NULL,
  recorded_at DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_weight_user_date (user_id, recorded_at),
  CONSTRAINT fk_weight_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Achievements (Unlocked user milestones)
CREATE TABLE IF NOT EXISTS achievements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  achievement_code VARCHAR(64) NOT NULL,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL,
  unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_achievement (user_id, achievement_code),
  CONSTRAINT fk_achievements_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
