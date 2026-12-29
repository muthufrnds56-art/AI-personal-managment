# CartPole Environment Creation and Visualization
import gymnasium as gym
import matplotlib.pyplot as plt
 
# Create CartPole Environment
env = gym.make("CartPole-v1", render_mode="rgb_array")
 
# Reset Environment
state, info = env.reset()
 
print("="*55)
print("      CARTPOLE ENVIRONMENT")
print("="*55)
 
print("\nEnvironment Name : CartPole-v1")
 
print("\nObservation Space :")
print(env.observation_space)
 
print("\nAction Space :")
print(env.action_space)
 
print("\nNumber of Actions :", env.action_space.n)
 
print("\nInitial State :")
print(state)
 
# Render Environment
frame = env.render()
 
plt.figure(figsize=(8,5))
plt.imshow(frame)
plt.title("CartPole-v1 Environment")
plt.axis("off")
plt.show()
 
print("\nEnvironment created successfully.")
 
env.close()
