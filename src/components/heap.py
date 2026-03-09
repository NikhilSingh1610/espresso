import heapq  

def astar_graph(graph, heuristic, start, goal):
    open_set = []  
    heapq.heappush(open_set, (0, start))  

    g_cost = {node: float('inf') for node in graph}
    g_cost[start] = 0 

    parent = {} 

    while open_set:
        _, current = heapq.heappop(open_set)  
      

        if current == goal: 
            path = []
            while current in parent:
                path.append(current)
                current = parent[current]
            path.append(start)
            return path[::-1] 


        for neighbor, cost in graph[current].items():

            temp_g = g_cost[current] + cost  
       

            if temp_g < g_cost[neighbor]:
                parent[neighbor] = current  
                g_cost[neighbor] = temp_g   

                f_cost = temp_g + heuristic(neighbor)  
               

                heapq.heappush(open_set, (f_cost, neighbor))  
                

    return None 



graph = {
    'A': {'B': 1, 'C': 3}, 
    'B': {'D': 1},          
    'C': {'D': 1},         
    'D': {}              
}

heuristic = {
    'A': 3,
    'B': 2,
    'C': 1,
    'D': 0
}
path = astar_graph(graph, lambda x: heuristic[x], 'A', 'D')

print("Optimal Path:", path) 