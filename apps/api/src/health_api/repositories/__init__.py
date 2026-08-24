"""Repository layer — the ONLY place that talks to Appwrite.

Controllers never import the Appwrite SDK directly; they call repositories.
Each repository owns the queries for one entity module.
"""
