from collections import deque

def bfs(graph, start):
    visited = set()          
    queue = deque([start])    
    result = []               

    while queue:
        node = queue.popleft()  

        if node not in visited:
            visited.add(node)   
            result.append(node) 

            
            queue.extend(graph[node])

    return result


graph = {
    'A': ['B', 'C'],
    'B': ['D', 'E'],
    'C': ['F'],
    'D': [],
    'E': ['F'],
    'F': []
}
print("BFS:", bfs(graph, 'A'))




def dfs_iterative(graph, start):
    visited = set()       
    stack = [start]         
    result = []            

    while stack:
        node = stack.pop()  

        if node not in visited:
            visited.add(node)  
            result.append(node)

        
            stack.extend(reversed(graph[node]))

    return result

# Example usage
print("DFS (Iterative):", dfs_iterative(graph, 'A'))

